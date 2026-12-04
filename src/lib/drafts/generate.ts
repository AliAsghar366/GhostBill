import type { Cadence, DraftType } from "@/lib/types";
import { fmtDate, fmtMoney } from "@/lib/money";

export interface DraftContext {
  merchantName: string;
  cadence: Cadence;
  currency: string;
  latestAmount: string;
  lastChargeDate: string;
  firstChargeDate: string;
  chargeCount: number;
  /** Most recent charges, newest first: [date, amount]. */
  recentCharges: [string, string][];
  priceIncrease?: { previous: string; latest: string; observedAt: string } | null;
}

export interface GeneratedDraft {
  subject: string;
  body: string;
  provenance: string;
}

const PROVENANCE =
  "Generated from a fixed template using only the merchant name and charges found in your uploaded statement. " +
  "GhostBill does not know this merchant's support address, cancellation page or refund policy, so none are included.";

const cadenceWord: Record<Cadence, string> = {
  weekly: "weekly",
  monthly: "monthly",
  quarterly: "quarterly",
  annual: "annual",
};

function chargeLines(ctx: DraftContext, n = 3): string {
  return ctx.recentCharges
    .slice(0, n)
    .map(([d, a]) => `  - ${fmtDate(d)}: ${fmtMoney(a, ctx.currency)}`)
    .join("\n");
}

export function generateDraft(type: DraftType, ctx: DraftContext): GeneratedDraft {
  const amt = fmtMoney(ctx.latestAmount, ctx.currency);
  const last = fmtDate(ctx.lastChargeDate);

  if (type === "cancellation_email") {
    return {
      subject: `Request to cancel my ${ctx.merchantName} subscription`,
      body: [
        `Hello ${ctx.merchantName} support,`,
        "",
        `I would like to cancel my ${ctx.merchantName} subscription, which appears on my statement as a ${cadenceWord[ctx.cadence]} charge of ${amt} (most recent charge: ${last}).`,
        "",
        "Recent charges I can see:",
        chargeLines(ctx),
        "",
        "Please:",
        "  1. Cancel the subscription effective immediately (or at the end of the current billing period if that is the only option).",
        "  2. Confirm in writing that no further charges will be made.",
        "  3. Tell me if any action is needed on my side to complete the cancellation.",
        "",
        "Account email / username: [add your account details]",
        "",
        "Thank you,",
        "[Your name]",
      ].join("\n"),
      provenance: PROVENANCE,
    };
  }

  if (type === "refund_request") {
    const inc = ctx.priceIncrease
      ? `\nI also noticed my most recent charge (${fmtMoney(ctx.priceIncrease.latest, ctx.currency)}) is higher than the previous one (${fmtMoney(ctx.priceIncrease.previous, ctx.currency)}). Please explain the difference.\n`
      : "";
    return {
      subject: `Refund request for my ${last} ${ctx.merchantName} charge`,
      body: [
        `Hello ${ctx.merchantName} support,`,
        "",
        `I am writing to request a refund of the ${amt} charge made on ${last}.`,
        "[Briefly explain why, e.g. the charge was unexpected, I no longer use the service, or the amount was higher than before.]",
        inc,
        "Recent charges I can see:",
        chargeLines(ctx),
        "",
        "Please let me know whether this charge is eligible for a refund and how long it will take to process.",
        "",
        "Account email / username: [add your account details]",
        "",
        "Thank you,",
        "[Your name]",
      ].join("\n"),
      provenance: PROVENANCE,
    };
  }

  return {
    subject: `How to cancel ${ctx.merchantName} (general steps)`,
    body: [
      `Verified, merchant-specific cancellation steps for ${ctx.merchantName} are not available in GhostBill.`,
      "These are general steps that commonly work — check the merchant's official site or app for the exact process:",
      "",
      `  1. Sign in to your ${ctx.merchantName} account on the merchant's official website or app and look for Account, Billing, Plan or Subscription settings.`,
      "  2. If you subscribed through an app store or a payment provider (Apple, Google, PayPal), cancel there instead — the merchant cannot cancel those for you.",
      "  3. If you can't find a cancel option, contact the merchant's support using the contact details on their official website.",
      "  4. Keep the cancellation confirmation (screenshot or email).",
      `  5. Check your next statement: the ${cadenceWord[ctx.cadence]} charge of about ${amt} should stop. Then mark it Cancellation Confirmed in GhostBill.`,
    ].join("\n"),
    provenance:
      "General guidance only. No merchant-specific URLs, phone numbers or policies are included because GhostBill cannot verify them.",
  };
}
