import { describe, expect, it } from "vitest";
import { applyMapping, parseAmount, parseCsvText, parseDate, suggestMapping, CsvError, type ColumnMapping } from "@/lib/csv/parse";

const base: ColumnMapping = {
  date: "Date", description: "Description", amount: "Amount", amountSign: "negative_is_charge",
  dateFormat: "auto", decimalSeparator: ".", defaultCurrency: "USD",
};

describe("parseAmount", () => {
  it("handles symbols, parentheses, trailing minus and separators", () => {
    expect(parseAmount("$1,234.50", ".")?.toString()).toBe("1234.5");
    expect(parseAmount("(12.99)", ".")?.toString()).toBe("-12.99");
    expect(parseAmount("12.99-", ".")?.toString()).toBe("-12.99");
    expect(parseAmount("-12.99", ".")?.toString()).toBe("-12.99");
    expect(parseAmount("1.234,50", ",")?.toString()).toBe("1234.5");
    expect(parseAmount("", ".")).toBeNull();
    expect(parseAmount("abc", ".")).toBeNull();
  });
});

describe("parseDate", () => {
  it("parses ISO, mdy, dmy and rejects impossible dates", () => {
    expect(parseDate("2026-03-05", "ymd")).toBe("2026-03-05");
    expect(parseDate("03/05/2026", "mdy")).toBe("2026-03-03".replace("03-03", "03-05"));
    expect(parseDate("03/05/2026", "dmy")).toBe("2026-05-03");
    expect(parseDate("31/02/2026", "dmy")).toBeNull();
    expect(parseDate("garbage", "mdy")).toBeNull();
  });
});

describe("parseCsvText", () => {
  it("handles BOM, CRLF, quoted commas and escaped quotes, blank rows", () => {
    const csv = '﻿Date,Description,Amount\r\n2026-01-01,"Smith, ""Jones"" Co",-5.00\r\n\r\n2026-01-02,Plain,-1.00\r\n';
    const p = parseCsvText(csv);
    expect(p.headers).toEqual(["Date", "Description", "Amount"]);
    expect(p.rows).toHaveLength(2);
    expect(p.rows[0].Description).toBe('Smith, "Jones" Co');
  });
  it("rejects empty/binary/too large", () => {
    expect(() => parseCsvText("")).toThrow(CsvError);
    expect(() => parseCsvText("a,b\u0000\n1,2")).toThrow(CsvError);
    expect(() => parseCsvText("x".repeat(3 * 1024 * 1024))).toThrow(/2 MB/);
  });
  it("flags malformed rows", () => {
    const p = parseCsvText("Date,Description,Amount\n2026-01-01,A\n2026-01-02,B,-1");
    expect(p.warnings.join(" ")).toMatch(/different number of columns/);
  });
});

describe("applyMapping", () => {
  it("skips malformed date / blank amount, drops duplicates, keeps refunds", () => {
    const p = parseCsvText(
      ["Date,Description,Amount", "2026-01-01,A,-5.00", "2026-01-01,A,-5.00", "notadate,B,-1", "2026-01-03,C,", "2026-01-04,Refund,5.00"].join("\n"),
    );
    const r = applyMapping(p, base);
    expect(r.transactions.map((t) => t.amount)).toEqual(["5.00", "-5.00"]);
    expect(r.duplicatesRemoved).toBe(1);
    expect(r.skipped.map((s) => s.row)).toEqual([4, 5]);
  });
  it("supports debit/credit columns and decimal comma", () => {
    const p = parseCsvText("Date;Description;Debit;Credit\n2026-01-01;A;12,99;\n2026-01-02;B;;5,00".replace(/;/g, ","));
    expect(p.headers.length).toBe(4);
    const eu = parseCsvText('Date,Description,Debit,Credit\n2026-01-01,A,"12,99",\n2026-01-02,B,,"5,00"');
    const r = applyMapping(eu, { ...base, amount: undefined, debit: "Debit", credit: "Credit", decimalSeparator: "," });
    expect(r.transactions.map((t) => t.amount)).toEqual(["12.99", "-5.00"]);
  });
  it("flags an ambiguous date format and detects dmy when unambiguous", () => {
    const amb = parseCsvText("Date,Description,Amount\n03/04/2026,A,-1\n05/06/2026,B,-1");
    expect(suggestMapping(amb).dateFormatAmbiguous).toBe(true);
    const dmy = parseCsvText("Date,Description,Amount\n25/04/2026,A,-1");
    expect(applyMapping(dmy, base).transactions[0].date).toBe("2026-04-25");
  });
  it("suggests sign convention", () => {
    const p = parseCsvText("Date,Description,Amount\n2026-01-01,A,-5\n2026-01-02,B,-6");
    expect(suggestMapping(p).mapping.amountSign).toBe("negative_is_charge");
  });
});
