import * as React from "react";
import type { Metadata } from "next";
import { LoginCard } from "./login-card";

export const metadata: Metadata = {
  title: "Sign in · Qalamchi",
  description: "A calendar that knows what you are actually trying to do.",
};

export default function LoginPage() {
  // The ground and one card, as everywhere else in the app, with the one
  // promise worth making before sign-in set quietly underneath it.
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12">
      <div className="flex w-full max-w-[380px] flex-col items-center gap-4">
        <React.Suspense
          fallback={<div className="h-[560px] w-full rounded-xl skeleton" />}
        >
          <LoginCard />
        </React.Suspense>
        <p className="text-center text-[12px] leading-4 text-ink-3">
          Your data is yours. Row-level security, per account.
        </p>
      </div>
    </main>
  );
}
