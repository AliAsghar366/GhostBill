import { NextResponse } from "next/server";
import { z } from "zod";
import { must, readJson, route } from "@/lib/api/http";

export const PATCH = route(async ({ supabase, user }, req) => {
  const body = z.object({ display_name: z.string().trim().max(100).optional(), preferred_currency: z.string().regex(/^[A-Z]{3}$/).optional() }).refine((v) => Object.keys(v).length > 0).parse(await readJson(req));
  const data = must(await supabase.from("profiles").upsert({ id: user.id, ...body }).select("display_name,preferred_currency").single(), "update profile");
  return NextResponse.json({ profile: data });
});
