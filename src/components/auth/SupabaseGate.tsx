"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase/client";

interface AuthContextValue {
  user: User;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useSupabaseAuth() {
  return useContext(AuthContext);
}

export function SupabaseGate({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => getSupabaseClient(), []);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const ready = !supabase || authReady;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const authStateCommittedRef = useRef(false);

  useEffect(() => {
    if (!supabase) return;
    let mounted = true;
    const readyFallback = window.setTimeout(() => {
      if (mounted) setAuthReady(true);
    }, 5000);
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      // Do not let a delayed INITIAL_SESSION (often null) overwrite a newer sign-in event.
      if (event === "INITIAL_SESSION" && authStateCommittedRef.current) return;
      // A real sign-in / refresh event always carries a session. Ignore unexpected
      // null payloads instead of treating unrelated auth notifications as logout;
      // only initial hydration and the explicit SIGNED_OUT event clear the user.
      if (session?.user) {
        authStateCommittedRef.current = true;
        setUser(session.user);
      } else if (event === "INITIAL_SESSION" || event === "SIGNED_OUT") {
        authStateCommittedRef.current = true;
        setUser(null);
      }
      window.clearTimeout(readyFallback);
      setAuthReady(true);
    });
    return () => {
      mounted = false;
      window.clearTimeout(readyFallback);
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setMessage("");
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        if (!data.session) setMessage("Account created. Check your email to confirm, then sign in.");
        else {
          authStateCommittedRef.current = true;
          setUser(data.session.user);
          setMessage("Account created and signed in.");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
        authStateCommittedRef.current = true;
        setUser(data.session.user);
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut();
    if (error) setMessage(error.message);
  }, [supabase]);

  if (!ready) return <main className="grid min-h-screen place-items-center text-sm text-slate-500">Loading secure workspace…</main>;
  if (!supabase) return (
    <main className="grid min-h-screen place-items-center bg-canvas p-5">
      <section className="w-full max-w-lg rounded-2xl border border-amber-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-slate-900">Supabase configuration required</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (or <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>) in the deployment environment, then redeploy.</p>
      </section>
    </main>
  );
  if (!user) return (
    <main className="grid min-h-screen place-items-center bg-canvas p-5">
      <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-5 flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-600 font-bold text-white">N</div><div><h1 className="text-lg font-semibold text-slate-900">NL-Automate</h1><p className="text-xs text-slate-500">Secure design workspace</p></div></div>
        <h2 className="text-base font-semibold text-slate-800">{mode === "signin" ? "Sign in" : "Create your account"}</h2>
        <p className="mt-1 text-sm text-slate-500">Sign in to access your saved templates and workspace data.</p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <label className="block text-sm font-medium text-slate-700">Email<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-brand-500" /></label>
          <label className="block text-sm font-medium text-slate-700">Password<input type="password" required minLength={8} autoComplete={mode === "signin" ? "current-password" : "new-password"} value={password} onChange={(event) => setPassword(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 font-normal outline-none focus:border-brand-500" /></label>
          <button type="submit" disabled={busy} className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}</button>
        </form>
        {message ? <p role="status" className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">{message}</p> : null}
        <p className="mt-4 text-center text-sm text-slate-500">{mode === "signin" ? "Need an account?" : "Already have an account?"}{" "}<button type="button" onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMessage(""); }} className="font-semibold text-brand-700">{mode === "signin" ? "Sign up" : "Sign in"}</button></p>
      </section>
    </main>
  );

  return <AuthContext.Provider value={{ user, signOut }}><div className="min-h-screen"><div className="flex justify-end border-b border-slate-200 bg-white px-4 py-2 text-xs text-slate-600"><span className="mr-3 self-center">{user.email}</span><button type="button" onClick={() => void signOut()} className="font-medium text-brand-700 hover:text-brand-900">Sign out</button></div><div key={user.id}>{children}</div></div></AuthContext.Provider>;
}
