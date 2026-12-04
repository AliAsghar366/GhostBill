import { NextResponse } from "next/server";
import { ApiError, must, route } from "@/lib/api/http";
import { CsvError, LIMITS, parseCsvText, suggestMapping } from "@/lib/csv/parse";

export const POST = route(async ({ supabase, user }, req) => {
  // rate limit: max 20 uploads per hour per user
  const since = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await supabase.from("statements").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("created_at", since);
  if ((count ?? 0) >= 20) throw new ApiError("RATE_LIMITED", "Too many uploads. Please try again later.");

  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > LIMITS.maxBytes + 100_000) throw new ApiError("FILE_TOO_LARGE", "The file is larger than the 2 MB limit.");
  let form: FormData;
  try { form = await req.formData(); } catch { throw new ApiError("INVALID_REQUEST", "Expected a multipart file upload."); }
  const file = form.get("file");
  if (!(file instanceof File)) throw new ApiError("INVALID_REQUEST", "No file was provided.");
  if (file.size > LIMITS.maxBytes) throw new ApiError("FILE_TOO_LARGE", "The file is larger than the 2 MB limit.");

  const text = await file.text();
  let parsed;
  try {
    parsed = parseCsvText(text);
  } catch (e) {
    if (e instanceof CsvError) throw new ApiError(e.code, e.message, e.details);
    throw e;
  }
  const filename = file.name.replace(/[^\w.\- ()]/g, "_").slice(0, 200) || "statement.csv";
  const suggestion = suggestMapping(parsed);
  const row = must(
    await supabase
      .from("statements")
      .insert({ user_id: user.id, filename, status: "uploaded", row_count: parsed.rows.length, warnings: parsed.warnings, raw_csv: text })
      .select("id")
      .single(),
    "create statement",
  );
  return NextResponse.json(
    {
      statement_id: row.id,
      status: "uploaded",
      filename,
      row_count: parsed.rows.length,
      headers: parsed.headers,
      preview: parsed.rows.slice(0, LIMITS.previewRows),
      suggested_mapping: suggestion.mapping,
      date_format_ambiguous: suggestion.dateFormatAmbiguous,
      mapping_confident: suggestion.confident,
      warnings: parsed.warnings,
    },
    { status: 201 },
  );
});

export const GET = route(async ({ supabase, user }) => {
  const data = must(
    await supabase.from("statements").select("id,filename,status,row_count,imported_count,warnings,created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    "list statements",
  );
  return NextResponse.json({ statements: data });
});
