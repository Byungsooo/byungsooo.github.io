/* Quiet Hour sync: a tiny append-only event store for one family's acorn wallet.
   Devices keep working offline and push the events they made, then pull the ones they missed.
   A family is a long random code kept on each device; the server stores only its SHA-256. */

const ORIGINS = ["https://byungsooo.github.io", "http://localhost:8765", "http://127.0.0.1:8765"];
const KINDS = new Set(["earn", "buy", "use", "refund", "pin", "adjust", "gift"]);
const MAX_PUSH = 500;   // events accepted per request
const MAX_PULL = 1000;  // events returned per request

function cors(req) {
  const o = req.headers.get("Origin") || "";
  return {
    "Access-Control-Allow-Origin": ORIGINS.includes(o) ? o : ORIGINS[0],
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}
function json(req, status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...cors(req) } });
}
async function famHash(req) {
  const m = /^Bearer (QH-[A-Z2-9]{4}(?:-[A-Z2-9]{4}){4})$/.exec(req.headers.get("Authorization") || "");
  if (!m) return null;
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("quiet-hour-family|" + m[1]));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// Only well-formed events are stored; anything else is dropped.
function clean(e) {
  if (!e || typeof e !== "object") return null;
  const id = e.id, t = e.t;
  if (typeof id !== "string" || !/^[A-Za-z0-9_.-]{4,48}$/.test(id)) return null;
  if (typeof t !== "number" || !isFinite(t) || t < 1.6e12 || t > Date.now() + 7 * 864e5) return null;
  if (!KINDS.has(e.k)) return null;
  const out = { id, t: Math.round(t), k: e.k };
  if (e.n !== undefined) { if (!Number.isInteger(e.n) || Math.abs(e.n) > 10000) return null; out.n = e.n; }
  for (const f of ["item", "c", "d"]) if (e[f] !== undefined) { if (typeof e[f] !== "string" || e[f].length > 48) return null; out[f] = e[f]; }
  if (e.msg !== undefined) { if (typeof e.msg !== "string" || e.msg.length > 200) return null; out.msg = e.msg; }
  for (const f of ["from", "until"]) if (e[f] !== undefined) { if (typeof e[f] !== "number" || !isFinite(e[f]) || e[f] < 0 || e[f] > 1e13) return null; out[f] = Math.round(e[f]); }
  if (e.tiers !== undefined) {   // a gift challenge: up to 4 [acorns needed, acorns given]
    if (!Array.isArray(e.tiers) || e.tiers.length > 4) return null;
    for (const x of e.tiers) if (!Array.isArray(x) || x.length !== 2 || !x.every(v => Number.isInteger(v) && v >= 0 && v <= 1000)) return null;
    out.tiers = e.tiers.map(x => [x[0], x[1]]);
  }
  for (const f of ["pin", "salt"]) if (e[f] !== undefined) { if (typeof e[f] !== "string" || e[f].length > 80) return null; out[f] = e[f]; }
  return out;
}

export default {
  async fetch(req, env) {
    try { return await handle(req, env); }
    catch (e) { return json(req, 500, { error: "server" }); }   // keep CORS headers so the page can read the error
  }
};

async function handle(req, env) {
  {
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    if (req.method !== "POST") return json(req, 405, { error: "method" });
    const fam = await famHash(req);
    if (!fam) return json(req, 401, { error: "code" });
    let body = {};
    try { body = await req.json(); } catch (e) { return json(req, 400, { error: "json" }); }
    const db = env.DB;

    if (url.pathname === "/create") {
      await db.prepare("INSERT OR IGNORE INTO families (fam, created) VALUES (?, ?)").bind(fam, Date.now()).run();
      return json(req, 200, { ok: true });
    }
    if (url.pathname !== "/sync") return json(req, 404, { error: "path" });

    const known = await db.prepare("SELECT 1 FROM families WHERE fam = ?").bind(fam).first();
    if (!known) return json(req, 404, { error: "unknown" });

    const push = Array.isArray(body.events) ? body.events.slice(0, MAX_PUSH) : [];
    const rows = push.map(clean).filter(Boolean);
    if (rows.length) {
      const st = db.prepare("INSERT OR IGNORE INTO events (fam, id, t, body) VALUES (?, ?, ?, ?)");
      await db.batch(rows.map(e => st.bind(fam, e.id, e.t, JSON.stringify(e))));
    }
    const after = Number.isInteger(body.after) && body.after > 0 ? body.after : 0;
    const got = await db.prepare("SELECT seq, body FROM events WHERE fam = ? AND seq > ? ORDER BY seq LIMIT ?")
      .bind(fam, after, MAX_PULL + 1).all();
    const list = got.results || [];
    const more = list.length > MAX_PULL;
    const page = more ? list.slice(0, MAX_PULL) : list;
    return json(req, 200, {
      accepted: push.length,
      stored: rows.length,
      events: page.map(r => JSON.parse(r.body)),
      seq: page.length ? page[page.length - 1].seq : after,
      more
    });
  }
}
