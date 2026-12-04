"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Logo, Photo } from "@/components/Photo";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, inputCls } from "@/components/ui";

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const router = useRouter();
  const sp = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [fieldErr, setFieldErr] = useState<{ email?: string; password?: string }>({});

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(""); setNotice("");
    const fe: typeof fieldErr = {};
    if (!/^\S+@\S+\.\S+$/.test(email)) fe.email = "Enter a valid email address.";
    if (password.length < 8) fe.password = "Password must be at least 8 characters.";
    setFieldErr(fe);
    if (Object.keys(fe).length) return;
    setLoading(true);
    const supabase = createClient();
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback` } });
        if (error) throw error;
        if (data.session) { router.replace("/app"); router.refresh(); }
        else setNotice("Check your inbox: we sent a confirmation link. Open it, then sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const next = sp.get("next");
        router.replace(next && next.startsWith("/app") ? next : "/app");
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally { setLoading(false); }
  }

  async function reset() {
    if (!/^\S+@\S+\.\S+$/.test(email)) { setFieldErr({ email: "Enter your email first." }); return; }
    const { error } = await createClient().auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/app/settings` });
    if (error) setError(error.message); else setNotice("If an account exists for that email, a reset link is on its way.");
  }

  const isLogin = mode === "login";
  return (
    <main className="grid min-h-screen lg:grid-cols-2">
      <div className="hidden p-6 lg:block">
        <Photo name="card-laptop" priority className="h-full min-h-[480px]" sizes="50vw">
          <h2 className="text-3xl font-semibold">Find the subscriptions quietly draining your money.</h2>
          <p className="mt-2 max-w-md text-sm text-muted">Upload a statement, see the evidence, and get cancellation drafts you control.</p>
        </Photo>
      </div>
      <div className="grid place-items-center px-4 py-10"><div className="w-full max-w-sm">
        <Link href="/" className="mb-6 flex items-center justify-center gap-2 text-lg font-semibold"><Logo size={28} />GhostBill</Link>
        <form onSubmit={submit} noValidate className="space-y-4 rounded-xl border border-line bg-card p-6">
          <h1 className="text-xl font-semibold">{isLogin ? "Sign in" : "Create your account"}</h1>
          <Field label="Email" htmlFor="email" error={fieldErr.email}>
            <input id="email" type="email" autoComplete="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!fieldErr.email} />
          </Field>
          <Field label="Password" htmlFor="password" error={fieldErr.password} hint={isLogin ? undefined : "At least 8 characters."}>
            <input id="password" type="password" autoComplete={isLogin ? "current-password" : "new-password"} className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!fieldErr.password} />
          </Field>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          {notice && <p role="status" className="text-sm text-positive">{notice}</p>}
          <Button type="submit" loading={loading} className="w-full">{isLogin ? "Sign in" : "Create account"}</Button>
          {isLogin && <button type="button" onClick={reset} className="w-full text-center text-sm text-muted underline">Forgot password?</button>}
        </form>
        <p className="mt-4 text-center text-sm text-muted">
          {isLogin ? <>New here? <Link className="underline" href="/signup">Create an account</Link></> : <>Already have an account? <Link className="underline" href="/login">Sign in</Link></>}
        </p>
      </div></div>
    </main>
  );
}
