"use client";

import * as React from "react";
import { Check, Copy, KeyRound, Sparkles, Unlink } from "lucide-react";
import { useStore } from "@/lib/store";
import { SOLO } from "@/lib/local-db";
import { Button } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/overlays";
import { Card, CARD_PX } from "@/components/ui/card";
import { Block, Callout, Pane, Row } from "./ui";

// =========================================================
// Claude connector.
//
// Makes a secret connector URL for the Claude app (claude.ai → Settings →
// Connectors → Add custom connector). Only the SHA-256 of the secret is kept,
// in profiles.prefs.connector_hash, so the full URL is shown exactly once —
// like an API key. Making a new one replaces the old; revoking clears it.
// The server half is /api/mcp/[token].
// =========================================================

async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function newSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function ClaudeSection() {
  const profile = useStore((s) => s.profile);
  const updateProfile = useStore((s) => s.updateProfile);
  const toast = useStore((s) => s.toast);

  const [url, setUrl] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [revokeOpen, setRevokeOpen] = React.useState(false);

  if (SOLO || !profile) return null;
  const connected = typeof profile.prefs?.connector_hash === "string";

  async function generate() {
    if (!profile) return;
    const secret = newSecret();
    const hash = await sha256(secret);
    updateProfile({ prefs: { ...(profile.prefs ?? {}), connector_hash: hash } });
    setUrl(`${window.location.origin}/api/mcp/${secret}`);
  }

  function revoke() {
    if (!profile) return;
    const { connector_hash: _gone, ...rest } = profile.prefs ?? {};
    void _gone;
    updateProfile({ prefs: rest });
    setUrl(null);
    toast({ title: "Claude disconnected", description: "The old connector link no longer works." });
  }

  function copy(text: string) {
    navigator.clipboard?.writeText(text).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 1600); },
      () => toast({ title: "Couldn't copy", tone: "danger" }),
    );
  }

  return (
    <Pane
      title="Claude"
      description="Talk to Qalamchi from the Claude app — by voice, in any language. Claude can add events and tasks, tick things off, and log Quran pages, salah, habits and books for you."
    >
      <Card className={CARD_PX}>
        {url ? (
          <Block className="flex flex-col gap-3">
            <Callout tone="warn" title="Copy it now — it's shown only once">
              Anyone with this link can read and change your planner. Keep it private.
            </Callout>
            <div className="flex flex-wrap items-center gap-2">
              <code className="max-w-full overflow-x-auto rounded-md border border-line-strong px-3 py-1.5 font-mono text-[13px] text-ink">
                {url}
              </code>
              <Button variant="secondary" size="sm" onClick={() => copy(url)}>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
            <ol className="ml-4 list-decimal space-y-1 text-[14px] text-ink-2">
              <li>Open <b>claude.ai</b> → Settings → <b>Connectors</b> → <b>Add custom connector</b>.</li>
              <li>Name it <b>Qalamchi</b>, paste the link, and click Add.</li>
              <li>On your iPhone, the Claude app picks it up automatically. Just say what you did.</li>
            </ol>
          </Block>
        ) : connected ? (
          <>
            <Row label="Connected" hint="Claude can use your planner through your connector link.">
              <span className="inline-flex items-center gap-1.5 text-[14px] text-ink-2">
                <Check className="size-3.5" aria-hidden />
                Active
              </span>
            </Row>
            <Row label="The link" hint="A new link replaces the old one. Disconnecting stops it at once.">
              <div className="flex flex-wrap gap-2">
                <Button variant="secondary" size="sm" onClick={() => void generate()}>
                  <KeyRound className="size-3.5" />
                  Make a new link
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setRevokeOpen(true)}>
                  <Unlink className="size-3.5" />
                  Disconnect
                </Button>
              </div>
            </Row>
          </>
        ) : (
          <Row label="Not connected" hint="Makes a private connector link for the Claude app, shown once.">
            <Button variant="primary" size="sm" onClick={() => void generate()}>
              <Sparkles className="size-3.5" />
              Connect Claude
            </Button>
          </Row>
        )}
      </Card>

      <ConfirmDialog
        open={revokeOpen}
        onClose={() => setRevokeOpen(false)}
        onConfirm={revoke}
        title="Disconnect Claude?"
        description="The connector link stops working right away. Nothing Claude already added is removed."
        confirmLabel="Disconnect"
      />
    </Pane>
  );
}
