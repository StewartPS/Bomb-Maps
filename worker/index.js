/* Bomb Maps Worker.
   Static files never reach this code: wrangler.jsonc sends only /api/* here
   (run_worker_first), and everything else is served from the edge as static
   assets. The only other path routed here is /news.html (see below).
   www.bombmaps.co.uk is redirected by a Cloudflare redirect rule on the zone,
   as for Sweep, not here: static requests never reach this code. */

const CANONICAL_HOST = "bombmaps.co.uk";
const MAX_FIELD = 4000;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/corrections") return corrections(request, env);
    if (url.pathname === "/api/health") return json({ ok: true });

    // Serve the news page at its canonical .html URL instead of letting
    // html_handling 307 it to /news.
    if (url.pathname === "/news.html") {
      url.pathname = "/news";
      return env.ASSETS.fetch(new Request(url, request));
    }

    if (url.pathname.startsWith("/api/")) return json({ error: "Not found" }, 404);
    return env.ASSETS.fetch(request);
  }
};

/* POST /api/corrections — the "Suggest a correction" form (js/app.js,
   CORRECTIONS_ENDPOINT). Stored in D1 for review; nothing is published
   automatically. */
async function corrections(request, env) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, { Allow: "POST" });

  // Only accept posts from the site itself, so the endpoint can't be used as
  // a free form backend by anyone else.
  const origin = request.headers.get("Origin") || "";
  const self = new URL(request.url).origin;
  if (origin && origin !== self && origin !== `https://${CANONICAL_HOST}`) {
    return json({ error: "Forbidden" }, 403);
  }

  if (!env.DB) return json({ error: "Corrections are not switched on yet" }, 503);

  if (env.CORRECTIONS_LIMITER) {
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const { success } = await env.CORRECTIONS_LIMITER.limit({ key: ip });
    if (!success) return json({ error: "Too many corrections from this address — try again in a minute." }, 429);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Expected JSON" }, 400);
  }

  const field = (name) => (typeof body[name] === "string" ? body[name].trim().slice(0, MAX_FIELD) : "");
  const detail = field("detail");
  if (!detail) return json({ error: "Please describe what needs correcting." }, 400);

  await env.DB.prepare(
    `INSERT INTO corrections (record_id, kind, subject, detail, source, sender, message, country)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      field("recordId"),
      field("kind"),
      field("subject"),
      detail,
      field("source"),
      field("from"),
      field("message"),
      request.cf?.country || null
    )
    .run();

  return json({ ok: true }, 201);
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers }
  });
}
