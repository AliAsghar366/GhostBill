import { NextResponse } from "next/server";

/** Liveness + dependency reachability (no data touched, no secrets returned). */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let auth = false;
  try {
    const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "" }, signal: AbortSignal.timeout(5000) });
    auth = r.ok;
  } catch { /* unreachable */ }
  return NextResponse.json({ ok: auth, checks: { supabase_auth: auth } }, { status: auth ? 200 : 503 });
}
