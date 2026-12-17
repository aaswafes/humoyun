// End-to-end check of offline + realtime sync against the real project.
// Creates a throwaway account, exercises it, and deletes it at the end.
// Run against a production build (the service worker is production-only):
//   npm run build && npx next start -p 3100 &
//   set -a && . ./.env.local && set +a && node scripts/e2e-sync.mjs
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";

const BASE = process.env.BASE ?? "http://localhost:3100";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL, service = process.env.SUPABASE_SERVICE_ROLE_KEY;
const admin = createClient(url, service, { auth: { persistSession: false } });
const email = `qa-sync-${Date.now()}@users.qalamchi.app`, password = `T-${Math.random().toString(36).slice(2)}-x9`;
const results = [];
const check = (name, ok, extra = "") => { results.push([ok ? "PASS" : "FAIL", name, extra]); console.log(ok ? "PASS" : "FAIL", name, extra); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function tasksTitled(userId, title) {
  const { data } = await admin.from("tasks").select("id,title,deleted_at").eq("user_id", userId).eq("title", title);
  return data ?? [];
}
async function waitFor(fn, ms = 15000) { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleep(500); } return false; }

const { data: created, error: cErr } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
if (cErr) { console.error("createUser", cErr.message); process.exit(1); }
const userId = created.user.id;
const browser = await chromium.launch();
try {
  const ctxA = await browser.newContext();
  const a = await ctxA.newPage();
  a.on("pageerror", (e) => console.log("pageerror A:", e.message));
  await a.goto(`${BASE}/login`);
  await a.locator("input").first().fill(email);
  await a.locator('input[type="password"]').fill(password);
  await a.locator('button[type="submit"]').click();
  await a.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 30000 });
  await a.waitForFunction(() => !!window.__qalamchiStore?.getState().ready, null, { timeout: 30000 });
  check("login + hydrate", true);

  // 1. online write reaches the DB
  await a.evaluate(() => window.__qalamchiStore.getState().addTask({ title: "e2e-online" }));
  check("online add saved", await waitFor(async () => (await tasksTitled(userId, "e2e-online")).length === 1));

  // 2. second device (context B) sees a change from A live via realtime
  const ctxB = await browser.newContext({ storageState: await ctxA.storageState() });
  const b = await ctxB.newPage();
  await b.goto(`${BASE}/`);
  await b.waitForFunction(() => !!window.__qalamchiStore?.getState().ready, null, { timeout: 30000 });
  await sleep(3000); // let the realtime socket subscribe
  await a.evaluate(() => window.__qalamchiStore.getState().addTask({ title: "e2e-realtime" }));
  check("realtime: B sees A's new task", await waitFor(() => b.evaluate(() => window.__qalamchiStore.getState().tasks.some((t) => t.title === "e2e-realtime"))));
  // a change made directly in the DB (another device) also arrives
  const [rt] = await tasksTitled(userId, "e2e-realtime");
  await admin.from("tasks").update({ title: "e2e-realtime-renamed", updated_at: new Date().toISOString() }).eq("id", rt.id);
  check("realtime: rename from elsewhere arrives in A", await waitFor(() => a.evaluate(() => window.__qalamchiStore.getState().tasks.some((t) => t.title === "e2e-realtime-renamed"))));

  // 3. offline write survives closing the tab
  await ctxA.setOffline(true);
  await a.evaluate(() => window.__qalamchiStore.getState().addTask({ title: "e2e-offline" }));
  await sleep(1500);
  const pendingOffline = await a.evaluate(() => window.__qalamchiStore.getState().pendingWrites);
  check("offline write queued, not rolled back", pendingOffline >= 1 && await a.evaluate(() => window.__qalamchiStore.getState().tasks.some((t) => t.title === "e2e-offline")), `pending=${pendingOffline}`);
  check("offline write not yet in DB", (await tasksTitled(userId, "e2e-offline")).length === 0);
  await sleep(1500); // let the device copy save
  await a.close();
  await ctxA.setOffline(false);
  const a2 = await ctxA.newPage();
  await a2.goto(`${BASE}/`);
  await a2.waitForFunction(() => !!window.__qalamchiStore?.getState().ready, null, { timeout: 30000 });
  check("offline write sent after tab reopened", await waitFor(async () => (await tasksTitled(userId, "e2e-offline")).length === 1));

  // 4. app opens offline from the device copy (needs the service worker's cached page)
  await sleep(2000);
  await ctxA.setOffline(true);
  const a3 = await ctxA.newPage();
  a3.on("console", (m) => { if (m.type() === "error") console.log("a3 console:", m.text().slice(0, 160)); });
  let opened = false;
  try {
    await a3.goto(`${BASE}/`, { timeout: 15000 });
    opened = await a3.waitForFunction(() => window.__qalamchiStore?.getState().ready && window.__qalamchiStore.getState().tasks.some((t) => t.title === "e2e-offline"), null, { timeout: 20000 }).then(() => true, () => false);
  } catch (e) { console.log("offline open:", e.message); }
  if (!opened) {
    const diag = await a3.evaluate(async () => ({
      hasStore: !!window.__qalamchiStore,
      state: window.__qalamchiStore ? (({ ready, loading, userId, offline, pendingWrites, tasks }) => ({ ready, loading, userId, offline, pendingWrites, tasks: tasks.length }))(window.__qalamchiStore.getState()) : null,
      sw: !!navigator.serviceWorker?.controller,
      title: document.title, body: document.body.innerText.slice(0, 200),
    })).catch((e) => ({ err: e.message }));
    console.log("DIAG", JSON.stringify(diag));
  }
  check("app opens offline with data, not the login page", opened && !a3.url().includes("/login"), a3.url());
  await ctxA.setOffline(false);
} finally {
  await browser.close();
  await admin.from("tasks").delete().eq("user_id", userId);
  await admin.from("profiles").delete().eq("id", userId);
  const { error } = await admin.auth.admin.deleteUser(userId);
  console.log("cleanup:", error ? error.message : "test account deleted");
}
const failed = results.filter((r) => r[0] === "FAIL").length;
console.log(`${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
