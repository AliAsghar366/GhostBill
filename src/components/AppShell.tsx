"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Bell, Ghost, LayoutDashboard, LogOut, Repeat, Settings, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cx, ToastProvider } from "@/components/ui";

const NAV = [
  { href: "/app", label: "Dashboard", Icon: LayoutDashboard, exact: true },
  { href: "/app/upload", label: "Upload", Icon: Upload },
  { href: "/app/subscriptions", label: "Subscriptions", Icon: Repeat },
  { href: "/app/alerts", label: "Price alerts", Icon: Bell },
  { href: "/app/analytics", label: "Savings", Icon: BarChart3 },
  { href: "/app/settings", label: "Settings", Icon: Settings },
];

export function AppShell({ email, alertCount, children }: { email: string; alertCount: number; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const active = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path.startsWith(n.href));
  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }
  return (
    <ToastProvider>
      <div className="min-h-screen md:grid md:grid-cols-[240px_1fr]">
        <aside className="hidden border-r border-line bg-surface p-4 md:flex md:flex-col" aria-label="Sidebar">
          <Link href="/app" className="mb-6 flex items-center gap-2 px-2 text-lg font-semibold"><Ghost className="size-5 text-accent" aria-hidden />GhostBill</Link>
          <nav className="flex-1 space-y-1">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n) ? "page" : undefined}
                className={cx("flex items-center gap-3 rounded-lg px-3 py-2 text-sm", active(n) ? "bg-accent/15 text-ink" : "text-muted hover:bg-card hover:text-ink")}>
                <n.Icon className="size-4" aria-hidden />{n.label}
                {n.href === "/app/alerts" && alertCount > 0 && <span className="ml-auto rounded-full bg-warning/20 px-2 text-xs text-warning">{alertCount}</span>}
              </Link>
            ))}
          </nav>
          <div className="border-t border-line pt-3 text-xs text-muted">
            <p className="truncate px-2" title={email}>{email}</p>
            <button onClick={signOut} className="mt-2 flex w-full items-center gap-2 rounded-lg px-2 py-2 hover:bg-card hover:text-ink"><LogOut className="size-4" aria-hidden />Sign out</button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-col">
          <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-3 md:hidden">
            <Link href="/app" className="flex items-center gap-2 font-semibold"><Ghost className="size-5 text-accent" aria-hidden />GhostBill</Link>
            <button onClick={signOut} className="flex items-center gap-1 text-sm text-muted"><LogOut className="size-4" aria-hidden />Sign out</button>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-8">{children}</main>
          <nav aria-label="Mobile" className="fixed inset-x-0 bottom-0 z-40 flex justify-around border-t border-line bg-surface py-1 md:hidden">
            {NAV.filter((n) => n.href !== "/app/analytics").map((n) => (
              <Link key={n.href} href={n.href} aria-current={active(n) ? "page" : undefined} className={cx("flex min-w-14 flex-col items-center gap-0.5 rounded-lg px-2 py-1.5 text-[11px]", active(n) ? "text-accent" : "text-muted")}>
                <n.Icon className="size-5" aria-hidden />{n.label.split(" ")[0]}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </ToastProvider>
  );
}
