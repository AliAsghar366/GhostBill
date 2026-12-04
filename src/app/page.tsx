import Link from "next/link";
import { FileUp, Radar, Eye, MailX, PiggyBank, ShieldCheck } from "lucide-react";
import { Logo, Photo, type PhotoName } from "@/components/Photo";

const steps = [
  { Icon: FileUp, t: "Upload", d: "Drop in a CSV export from your bank or card. No bank login required." },
  { Icon: Radar, t: "Discover", d: "We find repeating charges and show the evidence behind each one." },
  { Icon: Eye, t: "Understand", d: "See monthly and annual cost, plus possible price increases." },
  { Icon: MailX, t: "Cancel", d: "Get an editable cancellation or refund draft you send yourself." },
  { Icon: PiggyBank, t: "Save", d: "Track savings only once you confirm a cancellation." },
];

export default function Landing() {
  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold"><Logo size={28} />GhostBill</Link>
        <nav className="flex items-center gap-3 text-sm">
          <Link href="/login" className="rounded-lg px-3 py-2 text-muted hover:text-ink">Sign in</Link>
          <Link href="/signup" className="rounded-lg bg-accent px-4 py-2 font-semibold text-[#0b1020]">Create account</Link>
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 md:grid-cols-2 md:py-20">
          <div>
            <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">Find the subscriptions quietly draining your money.</h1>
            <p className="mt-5 text-lg text-muted">Upload a statement, uncover recurring charges, spot possible price hikes, and get cancellation help.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="rounded-lg bg-accent px-6 py-3 font-semibold text-[#0b1020]">Scan My Statement</Link>
              <a href="#how" className="rounded-lg border border-line px-6 py-3 hover:border-accent">See How It Works</a>
            </div>
            <p className="mt-4 text-sm text-muted">GhostBill analyzes CSV files you upload. It does not connect to your bank. Detected recurring charges are patterns and estimates, not guaranteed subscription records.</p>
          </div>

          <div className="space-y-4">
          <Photo name="card-laptop" priority className="hidden h-44 md:block" sizes="(min-width: 768px) 45vw, 0px"><p className="text-sm font-medium">Every online charge, in one place.</p></Photo>
          <div className="rounded-2xl border border-line bg-surface p-5" aria-label="Sample product preview (demo data)">
            <p className="mb-3 text-xs uppercase tracking-wide text-muted">Sample preview — demo data</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-card p-4"><p className="text-xs text-muted">Recurring / year</p><p className="text-2xl font-semibold">$1,468.20</p></div>
              <div className="rounded-xl bg-card p-4"><p className="text-xs text-muted">Possible price changes</p><p className="text-2xl font-semibold text-warning">1</p></div>
            </div>
            <ul className="mt-3 divide-y divide-line rounded-xl bg-card text-sm">
              {[["Streamflix.com", "Monthly", "$17.99", "Possible price increase"], ["Pulsefit Gym", "Monthly", "$29.99", "High confidence"], ["Cloudnotes Annual Plan", "Annual", "$59.99", "Needs review"]].map((r) => (
                <li key={r[0]} className="flex items-center justify-between gap-2 p-3"><span>{r[0]}<span className="block text-xs text-muted">{r[1]} · {r[3]}</span></span><span className="font-medium">{r[2]}</span></li>
              ))}
            </ul>
          </div>
          </div>
        </section>

        <section id="how" className="mx-auto max-w-6xl px-5 py-12">
          <h2 className="text-2xl font-semibold">How it works</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-5">
            {steps.map(({ Icon, t, d }, i) => (
              <li key={t} className="rounded-xl border border-line bg-card p-5">
                <Icon className="size-5 text-accent" aria-hidden />
                <h3 className="mt-3 font-semibold">{i + 1}. {t}</h3>
                <p className="mt-1 text-sm text-muted">{d}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12">
          <div className="grid gap-4 md:grid-cols-3">
            {([["statement-review", "Evidence, not guesses", "Every detection lists the matched dates, amounts and cadence. Ambiguous patterns are labelled Needs Review."], ["analytics-laptop", "Cautious price alerts", "We say “possible price increase”. Tax, currency, usage and plan changes can all explain a higher charge."], ["signing-papers", "You stay in control", "Drafts are editable text. GhostBill never sends email or cancels anything for you."]] as [PhotoName, string, string][]).map(([img, t, d]) => (
              <div key={t} className="overflow-hidden rounded-xl border border-line bg-card">
                <Photo name={img} className="h-40 rounded-none border-0" sizes="(min-width: 768px) 33vw, 100vw" />
                <div className="p-5"><h3 className="font-semibold">{t}</h3><p className="mt-1 text-sm text-muted">{d}</p></div>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-12">
          <div className="flex gap-4 rounded-xl border border-line bg-surface p-6">
            <ShieldCheck className="mt-1 size-6 shrink-0 text-positive" aria-hidden />
            <div>
              <h2 className="text-xl font-semibold">Privacy, plainly</h2>
              <p className="mt-2 text-sm text-muted">Your CSV is processed on our server and the parsed transactions are stored in your private account, protected by row-level security so only you can read them. The raw file text is deleted once analysis finishes. You can delete any statement, or all of your data, from Settings at any time. Detection is rule-based; your data is not sent to an AI provider.</p>
            </div>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-5 py-12">
          <Photo name="savings-growth" className="h-72 md:h-80" sizes="100vw">
            <h2 className="text-2xl font-semibold md:text-3xl">Stop paying for what you forgot you had.</h2>
            <p className="mt-2 max-w-xl text-sm text-muted">Savings only count once you confirm a cancellation — no inflated promises.</p>
            <div className="mt-4"><Link href="/signup" className="inline-block rounded-lg bg-accent px-6 py-3 font-semibold text-[#0b1020]">Scan My Statement</Link></div>
          </Photo>
        </section>
      </main>

      <footer className="mx-auto max-w-6xl border-t border-line px-5 py-8 text-sm text-muted">
        <p>© GhostBill · Built for the Kiroween hackathon. Demo data is fictional. Photos from Unsplash.</p>
      </footer>
    </div>
  );
}
