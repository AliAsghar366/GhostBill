import { NextResponse } from "next/server";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { ZodError } from "zod";
import { createClient } from "@/lib/supabase/server";

export type ErrorCode =
  | "UNAUTHENTICATED" | "INVALID_REQUEST" | "INVALID_CSV" | "FILE_TOO_LARGE" | "TOO_MANY_ROWS" | "EMPTY_FILE"
  | "NOT_FOUND" | "CONFLICT" | "RATE_LIMITED" | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401, INVALID_REQUEST: 400, INVALID_CSV: 422, FILE_TOO_LARGE: 413, TOO_MANY_ROWS: 413,
  EMPTY_FILE: 422, NOT_FOUND: 404, CONFLICT: 409, RATE_LIMITED: 429, INTERNAL: 500,
};

export class ApiError extends Error {
  constructor(public code: ErrorCode, message: string, public details?: Record<string, unknown>) {
    super(message);
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof ApiError) {
    return NextResponse.json({ error: { code: e.code, message: e.message, details: e.details ?? {} } }, { status: STATUS[e.code] });
  }
  if (e instanceof ZodError) {
    return NextResponse.json(
      { error: { code: "INVALID_REQUEST", message: "The request was not valid.", details: { fields: e.issues.map((i) => i.path.join(".")) } } },
      { status: 400 },
    );
  }
  // Never leak stack traces, SQL or row contents.
  console.error("api error", e instanceof Error ? e.name : "unknown");
  return NextResponse.json({ error: { code: "INTERNAL", message: "Something went wrong. Please try again.", details: {} } }, { status: 500 });
}

export interface Ctx { supabase: SupabaseClient; user: User }

/** Wraps a handler: authenticates (server-verified), runs it as the user (RLS applies), maps errors. */
export function route<A extends unknown[]>(handler: (ctx: Ctx, req: Request, ...rest: A) => Promise<Response>) {
  return async (req: Request, ...rest: A): Promise<Response> => {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) throw new ApiError("UNAUTHENTICATED", "Please sign in to continue.");
      return await handler({ supabase, user: data.user }, req, ...rest);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** Throws a safe ApiError if a supabase call failed. Supabase messages are never forwarded to clients. */
export function must<T>(res: { data: T; error: { code?: string; message: string } | null }, what = "request"): NonNullable<T> {
  if (res.error) {
    console.error(`db error during ${what}`, res.error.code);
    throw new ApiError("INTERNAL", "Something went wrong. Please try again.");
  }
  return res.data as NonNullable<T>;
}

export async function readJson(req: Request, maxBytes = 200_000): Promise<unknown> {
  const text = await req.text();
  if (text.length > maxBytes) throw new ApiError("INVALID_REQUEST", "Request body is too large.");
  try { return JSON.parse(text); } catch { throw new ApiError("INVALID_REQUEST", "Body must be valid JSON."); }
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function assertUuid(id: string) {
  if (!UUID_RE.test(id)) throw new ApiError("NOT_FOUND", "Not found.");
}
