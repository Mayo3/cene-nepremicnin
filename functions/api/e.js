// Cloudflare Pages Function: collects what visitors do on the site (static/stats.js sends one event per beacon).
// Stored in the D1 database bound as DB (wrangler.toml). Without the binding events are dropped.
// No personal data: no IP address, no browser string, no id. Only the event, the page, a few values and the country.
const EVENTS = new Set(["view", "leave", "search", "pick", "filter", "building", "photo", "streetview", "tab", "link"]);

export async function onRequestPost({ request, env }) {
  if (!env.DB) return new Response(null, { status: 204 });
  const text = await request.text();
  if (text.length > 2000) return new Response(null, { status: 413 });
  let body;
  try { body = JSON.parse(text); } catch { return new Response(null, { status: 400 }); }
  const { e, p, m, ...props } = body || {};
  if (!EVENTS.has(e)) return new Response(null, { status: 204 });
  for (const k of Object.keys(props)) if (typeof props[k] === "string") props[k] = props[k].slice(0, 200);
  const now = Date.now();
  await env.DB.prepare(
    "INSERT INTO events (t, day, e, path, mob, country, props) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).bind(now, new Date(now).toISOString().slice(0, 10), e, String(p || "").slice(0, 160), m ? 1 : 0,
    (request.cf && request.cf.country) || "", JSON.stringify(props).slice(0, 600)).run();
  return new Response(null, { status: 204 });
}
