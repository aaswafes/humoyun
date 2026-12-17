import * as React from "react";
import type { Metadata } from "next";
import { LoginCard } from "./login-card";

export const metadata: Metadata = {
  title: "Sign in · Qalamchi",
  description: "A calendar that knows what you are actually trying to do.",
};

export default function LoginPage() {
  // The ground and one card, as everywhere else in the app. The sign-in
  // screen is a door, not a brochure: nothing on it but the way in.
  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12">
      <React.Suspense
        fallback={<div className="h-[468px] w-full max-w-[380px] rounded-xl skeleton" />}
      >
        <LoginCard />
      </React.Suspense>
    </main>
  );
}
