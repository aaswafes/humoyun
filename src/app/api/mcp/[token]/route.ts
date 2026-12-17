import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { loadUser } from "@/lib/assistant/day";
import { INSTRUCTIONS, TOOLS, callTool } from "@/lib/assistant/tools";

// =========================================================
// Qalamchi as a Claude connector (an MCP server, Streamable HTTP, stateless).
//
// Added in claude.ai → Settings → Connectors → "Add custom connector" with
// the URL from Qalamchi → Settings → Notifications → Claude. The secret is
// the last path segment: only its SHA-256 is stored, in profiles.prefs
// (`connector_hash`), so the database alone can't be used to call this.
// Revoking in Settings clears the hash and the URL stops working at once.
//
// Every response is plain JSON (no SSE stream): each tool call is a short
// database round trip, and the spec lets a server answer a POST that way.
// =========================================================

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

interface RpcRequest { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> }

const ok = (id: RpcRequest["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const fail = (id: RpcRequest["id"], code: number, message: string) => ({ jsonrpc: "2.0", id, error: { code, message } });

export async function POST(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = adminClient();
  if (!db) return NextResponse.json({ error: "not configured" }, { status: 503 });
  if (!token || token.length < 32) return new NextResponse("Not found", { status: 404 });

  const hash = createHash("sha256").update(token).digest("hex");
  const { data: owner } = await db.from("profiles").select("id")
    .eq("prefs->>connector_hash", hash).maybeSingle();
  // A wrong or revoked link looks like a page that isn't there.
  if (!owner) return new NextResponse("Not found", { status: 404 });

  let body: RpcRequest | RpcRequest[];
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(fail(null, -32700, "Parse error"), { status: 400 });
  }

  const batch = Array.isArray(body) ? body : [body];
  let ctx: Awaited<ReturnType<typeof loadUser>> | null = null;
  const replies: unknown[] = [];

  for (const msg of batch) {
    if (!msg || typeof msg.method !== "string") {
      // A response or garbage from the client: nothing to answer.
      continue;
    }
    const isNotification = msg.id === undefined || msg.id === null;
    if (isNotification) continue;

    switch (msg.method) {
      case "initialize": {
        const asked = String(msg.params?.protocolVersion ?? "");
        replies.push(ok(msg.id, {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "qalamchi", title: "Qalamchi", version: "1.0.0" },
          instructions: INSTRUCTIONS,
        }));
        break;
      }
      case "ping":
        replies.push(ok(msg.id, {}));
        break;
      case "tools/list":
        replies.push(ok(msg.id, {
          tools: TOOLS.map(({ name, description, inputSchema, annotations }) => ({
            name, description, inputSchema, ...(annotations ? { annotations } : {}),
          })),
        }));
        break;
      case "tools/call": {
        ctx ??= await loadUser(db, owner.id as string);
        const name = String(msg.params?.name ?? "");
        const args = (msg.params?.arguments as Record<string, unknown>) ?? {};
        const out = await callTool(ctx, name, args);
        replies.push(ok(msg.id, { content: [{ type: "text", text: out.text }], isError: out.isError }));
        break;
      }
      case "resources/list":
        replies.push(ok(msg.id, { resources: [] }));
        break;
      case "prompts/list":
        replies.push(ok(msg.id, { prompts: [] }));
        break;
      default:
        replies.push(fail(msg.id, -32601, `Method not found: ${msg.method}`));
    }
  }

  // Only notifications came in: acknowledge with 202 and no body.
  if (!replies.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(Array.isArray(body) ? replies : replies[0]);
}

// No server-initiated stream and no sessions: say so plainly.
export async function GET() {
  return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse("Method Not Allowed", { status: 405, headers: { Allow: "POST" } });
}
