"use client";

import * as React from "react";
import { PageBody, PageHeader } from "@/components/shell/page-header";
import { QuranScreen } from "@/components/quran/reader";

// The page number is read from the URL, so the reader renders on the client
// only; the boundary keeps the rest of the route prerenderable.
export default function QuranPage() {
  return (
    <React.Suspense
      fallback={
        <>
          <PageHeader title="Quran" actions={<span />} />
          <PageBody className="max-w-[920px]">{null}</PageBody>
        </>
      }
    >
      <QuranScreen />
    </React.Suspense>
  );
}
