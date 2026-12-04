import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, assertUuid, must, readJson, route } from "@/lib/api/http";
import { applyMapping, CsvError, parseCsvText, validateMapping, type ColumnMapping } from "@/lib/csv/parse";
import { ingestTransactions, runAnalysis } from "@/lib/server/analyze";

const col = z.string().min(1).max(200).optional();
const Body = z.object({
  mapping: z.object({
    date: z.string().min(1).max(200),
    description: z.string().min(1).max(200),
    amount: col, debit: col, credit: col, currency: col,
    amountSign: z.enum(["negative_is_charge", "positive_is_charge"]),
    dateFormat: z.enum(["auto", "ymd", "mdy", "dmy"]),
    decimalSeparator: z.enum([".", ","]),
    defaultCurrency: z.string().regex(/^[A-Z]{3}$/),
  }),
});

export const POST = route(async ({ supabase, user }, req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  assertUuid(id);
  const { mapping } = Body.parse(await readJson(req));
  const { data: st } = await supabase.from("statements").select("id,status,raw_csv,row_count").eq("id", id).maybeSingle();
  if (!st) throw new ApiError("NOT_FOUND", "Not found.");

  // Idempotent: an already-analysed statement just re-runs the (idempotent) reconciliation.
  if (st.status === "analyzed" || !st.raw_csv) {
    const summary = await runAnalysis(supabase, user.id);
    return NextResponse.json({ statement_id: id, status: "analyzed", already_analyzed: true, ...summary });
  }

  let parsed;
  try { parsed = parseCsvText(st.raw_csv); } catch (e) {
    if (e instanceof CsvError) throw new ApiError(e.code, e.message, e.details);
    throw e;
  }
  const bad = validateMapping(mapping as ColumnMapping, parsed.headers);
  if (bad) throw new ApiError("INVALID_REQUEST", bad);
  const result = applyMapping(parsed, mapping as ColumnMapping);
  if (!result.transactions.length) {
    must(await supabase.from("statements").update({ status: "failed", warnings: result.warnings }).eq("id", id), "mark failed");
    throw new ApiError("INVALID_CSV", "No valid transactions could be read with this column mapping.", { skipped: result.skipped.slice(0, 5) });
  }

  const inserted = await ingestTransactions(supabase, user.id, id, result.transactions);
  const summary = await runAnalysis(supabase, user.id);
  const warnings = [...parsed.warnings, ...result.warnings];
  const alreadyKnown = result.transactions.length - inserted;
  if (alreadyKnown > 0) warnings.push(`${alreadyKnown} transaction(s) were already imported from an earlier upload and were not duplicated.`);

  must(
    await supabase.from("statements").update({
      status: "analyzed", imported_count: inserted, currency_hint: mapping.defaultCurrency, warnings, raw_csv: null,
    }).eq("id", id),
    "finish statement",
  );
  await supabase.from("user_activity").insert({ user_id: user.id, entity_type: "statement", entity_id: id, action: "analyzed" });
  return NextResponse.json({
    statement_id: id, status: "analyzed", transactions_read: result.transactions.length, transactions_imported: inserted,
    skipped: result.skipped.slice(0, 20), warnings, ...summary,
  });
});
