"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Eye, EyeOff, AlertCircle, CheckCircle2, KeyRound, ChevronLeft,
} from "lucide-react";
import { supabase } from "@/lib/supabase/client";
import { Button, Input, Spinner } from "@/components/ui/primitives";
import { Field } from "@/components/ui/form";
import { credentialToEmail } from "@/lib/username";
import { BrandMark } from "@/components/shell/brand";

// Sign-in only. Qalamchi is a personal app: new accounts are not created here
// (public signup was closed on 2026-12-17). An account is a username and a
// password — see `@/lib/username` for how a username is stored.
//
// The two email modes below stay for the accounts made before usernames,
// which are the only ones with an inbox a link could ever reach.
type Mode = "signin" | "magic" | "reset";

// Each mode opens with a card title and one line under it. The wordmark and
// its tagline above stay the same in all three.
const TITLES: Record<Mode, { title: string; sub: string }> = {
  signin: { title: "Welcome back", sub: "Pick up where the day left off." },
  magic: { title: "Sign in with a link", sub: "We'll email you one that signs you straight in." },
  reset: { title: "Reset your password", sub: "For accounts made with an email address." },
};

function GoogleMark() {
  return (
    <svg viewBox="0 0 18 18" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.81.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

export function LoginCard() {
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next") || "/";

  const [mode, setMode] = React.useState<Mode>("signin");
  // A username in signin, an email address in the two link modes.
  const [identity, setIdentity] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [capsOn, setCapsOn] = React.useState(false);
  const [loading, setLoading] = React.useState<null | "email" | "google">(null);
  // An OAuth round trip that failed comes back with ?error=…; show it once.
  const [error, setError] = React.useState<string | null>(() => {
    const oauthError = params.get("error");
    return oauthError ? decodeURIComponent(oauthError) : null;
  });
  const [notice, setNotice] = React.useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = React.useState(false);
  const [googleEnabled, setGoogleEnabled] = React.useState(false);

  // Only offer Google if the project actually has the provider turned on —
  // a button that always 400s is worse than no button.
  React.useEffect(() => {
    let cancelled = false;
    fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (!cancelled && d?.external?.google) setGoogleEnabled(true); })
      .catch(() => { /* offline or blocked — just hide the button */ });
    return () => { cancelled = true; };
  }, []);

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setNotice(null);
    setNeedsConfirm(false);
  }

  async function resendConfirmation() {
    setLoading("email");
    const { error } = await supabase.auth.resend({ type: "signup", email: credentialToEmail(identity) });
    setLoading(null);
    if (error) setError(error.message);
    else {
      setNeedsConfirm(false);
      setNotice("Confirmation sent. Check your inbox, and your spam folder.");
    }
  }

  async function signInWithGoogle() {
    setLoading("google");
    setError(null);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) { setError(error.message); setLoading(null); }
  }

  function land() {
    router.push(next);
    router.refresh();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading("email");
    setError(null);
    setNotice(null);
    setNeedsConfirm(false);

    const typed = identity.trim();

    if (mode === "magic") {
      const { error } = await supabase.auth.signInWithOtp({
        email: typed,
        // Never let a magic link quietly create a new account.
        options: { shouldCreateUser: false, emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      setLoading(null);
      if (error) setError(error.message);
      else setNotice(`Link sent to ${typed}. It signs you in for 60 minutes.`);
      return;
    }

    if (mode === "reset") {
      const { error } = await supabase.auth.resetPasswordForEmail(typed, {
        redirectTo: `${window.location.origin}/auth/callback?next=/settings`,
      });
      setLoading(null);
      if (error) setError(error.message);
      else setNotice(`Reset link sent to ${typed}.`);
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({
      email: credentialToEmail(typed),
      password,
    });

    if (error) {
      setLoading(null);
      const message = error.message.toLowerCase();
      // The one failure with a real fix attached, so give it a button.
      if (message.includes("not confirmed")) {
        setNeedsConfirm(true);
        setError("This account hasn't been confirmed yet.");
      } else if (message.includes("invalid login credentials")) {
        setError("That username and password don't match.");
      } else {
        setError(error.message);
      }
      return;
    }

    land();
  }

  const copy = TITLES[mode];
  const passwordMode = mode === "signin";
  const busy = loading !== null;

  return (
    <div className="w-full max-w-[380px] rounded-xl border border-line bg-raised p-8 max-md:px-5 max-md:py-6">
      {!passwordMode && (
        <button
          type="button"
          onClick={() => switchMode("signin")}
          className="relative -ml-1.5 mb-5 inline-flex h-7 items-center gap-1 rounded-md px-1.5 text-[13px] text-ink-3 cursor-pointer transition-colors hover:bg-hover hover:text-ink touch-hit"
        >
          <ChevronLeft className="size-4" />
          Back to sign in
        </button>
      )}

      <div className="mb-6">
        <BrandMark size={28} />
        <h1 className="mt-4 text-[24px] font-bold leading-[30px] tracking-[-0.02em] text-ink">Qalamchi</h1>
        <p className="mt-1 text-[14px] leading-5 text-ink-3">
          A calendar that knows what you are actually trying to do.
        </p>
      </div>

      <div className="mb-5 border-t border-line-soft pt-5">
        <h2 className="text-[16px] font-medium tracking-[-0.01em] text-ink">{copy.title}</h2>
        <p className="mt-0.5 text-[14px] leading-5 text-ink-3">{copy.sub}</p>
      </div>

      {googleEnabled && passwordMode && (
        <>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={signInWithGoogle}
            disabled={busy}
            className="w-full"
          >
            {loading === "google" ? <Spinner className="size-4" /> : <GoogleMark />}
            Continue with Google
          </Button>
          <div className="my-5 flex items-center gap-3" aria-hidden>
            <span className="h-px flex-1 bg-line" />
            <span className="text-[12px] text-ink-3">or</span>
            <span className="h-px flex-1 bg-line" />
          </div>
        </>
      )}

      <form onSubmit={submit} className="space-y-4">
        <Field label={passwordMode ? "Username" : "Email"}>
          {(wiring) => (
            <Input
              {...wiring}
              type={passwordMode ? "text" : "email"}
              autoComplete={passwordMode ? "username" : "email"}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoFocus
              required
              value={identity}
              onChange={(e) => setIdentity(e.target.value)}
              placeholder={passwordMode ? "yourname" : "you@example.com"}
            />
          )}
        </Field>

        {passwordMode && (
          <Field
            label="Password"
            hint={
              mode === "signin" ? (
                <button
                  type="button"
                  onClick={() => switchMode("reset")}
                  className="relative text-[12px] text-ink-3 cursor-pointer transition-colors hover:text-ink touch-hit"
                >
                  Forgot?
                </button>
              ) : undefined
            }
          >
            {(wiring) => (
              <div className="relative">
                <Input
                  {...wiring}
                  type={showPassword ? "text" : "password"}
                  autoComplete={mode === "signin" ? "current-password" : "new-password"}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCapsOn(e.getModifierState?.("CapsLock") ?? false)}
                  placeholder="••••••••"
                  className="pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-1 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-ink-3 cursor-pointer transition-colors hover:bg-hover hover:text-ink touch-hit"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            )}
          </Field>
        )}

        {capsOn && passwordMode && (
          <p className="text-[13px] text-ink-3">Caps Lock is on.</p>
        )}

        {error && (
          <div role="alert" className="rounded-md bg-danger-soft px-3 py-2.5">
            <p className="flex items-start gap-2 text-[13px] leading-snug text-danger">
              <AlertCircle className="mt-px size-4 shrink-0" />
              {error}
            </p>
            {needsConfirm && (
              <button
                type="button"
                onClick={resendConfirmation}
                className="mt-1.5 ml-6 text-[13px] font-medium text-danger underline underline-offset-2 cursor-pointer"
              >
                Resend the confirmation email
              </button>
            )}
          </div>
        )}

        {notice && (
          <p role="status" className="flex items-start gap-2 rounded-md bg-success-soft px-3 py-2.5 text-[13px] leading-snug text-success">
            <CheckCircle2 className="mt-px size-4 shrink-0" />
            {notice}
          </p>
        )}

        <Button type="submit" variant="primary" size="lg" loading={loading === "email"} className="w-full">
          {mode === "signin" && "Sign in"}
          {mode === "magic" && "Email me a link"}
          {mode === "reset" && "Send reset link"}
        </Button>
      </form>

      {mode === "signin" && (
        <button
          type="button"
          onClick={() => switchMode("magic")}
          className="mt-4 flex h-8 w-full items-center justify-center gap-1.5 rounded-md text-[13px] text-ink-3 cursor-pointer transition-colors hover:bg-hover hover:text-ink touch:h-11"
        >
          <KeyRound className="size-4" />
          Signed up with an email? Use a link instead
        </button>
      )}
    </div>
  );
}
