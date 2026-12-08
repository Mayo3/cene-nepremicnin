// Cloudflare Pages Function: what visitors do on the site, as one page for the site's owners.
// Open https://cenenepremicnin.si/api/stats?key=<STATS_KEY>&days=30   (STATS_KEY: a secret of the Pages project)
// Visitor numbers, sources and speed are also in Cloudflare Web Analytics; this page adds what they search, filter
// and open.
export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  if (!env.STATS_KEY || url.searchParams.get("key") !== env.STATS_KEY) return new Response("not found", { status: 404 });
  if (!env.DB) return new Response("no database bound (DB)", { status: 500 });
  const days = Math.min(365, Math.max(1, Number(url.searchParams.get("days")) || 30));
  const since = new Date(Date.now() - (days - 1) * 864e5).toISOString().slice(0, 10);
  const q = async (sql, ...a) => (await env.DB.prepare(sql).bind(since, ...a).all()).results;
  const J = (k) => `json_extract(props, '$.${k}')`;

  const perDay = await q(`SELECT day, SUM(e = 'view') AS views, ROUND(100.0 * SUM(e = 'view' AND mob = 1) / MAX(1, SUM(e = 'view'))) AS mob,
      SUM(e = 'search') AS searches, SUM(e = 'filter') AS filters,
      ROUND(AVG(CASE WHEN e = 'leave' THEN ${J("s")} END)) AS secs
    FROM events WHERE day >= ? GROUP BY day ORDER BY day DESC`);
  const pages = await q(`SELECT path, SUM(e = 'view') AS views, ROUND(AVG(CASE WHEN e = 'leave' THEN ${J("s")} END)) AS secs,
      ROUND(AVG(CASE WHEN e = 'leave' THEN ${J("d")} END)) AS depth
    FROM events WHERE day >= ? AND e IN ('view', 'leave') GROUP BY path`);
  const refs = await q(`SELECT CASE WHEN ${J("ref")} = '' THEN '(neposredno ali neznano)' ELSE ${J("ref")} END AS k, COUNT(*) AS n
    FROM events WHERE day >= ? AND e = 'view' GROUP BY k ORDER BY n DESC LIMIT 20`);
  const campaigns = await q(`SELECT ${J("src")} AS k, COUNT(*) AS n FROM events WHERE day >= ? AND e = 'view' AND ${J("src")} <> ''
    GROUP BY k ORDER BY n DESC LIMIT 10`);
  const countries = await q(`SELECT country AS k, COUNT(*) AS n FROM events WHERE day >= ? AND e = 'view' GROUP BY k ORDER BY n DESC LIMIT 10`);
  const searches = await q(`SELECT lower(${J("q")}) AS k, COUNT(*) AS n, ROUND(AVG(${J("n")})) AS found
    FROM events WHERE day >= ? AND e = 'search' AND ${J("q")} <> '' GROUP BY k ORDER BY n DESC LIMIT 30`);
  const missing = await q(`SELECT lower(${J("q")}) AS k, COUNT(*) AS n FROM events
    WHERE day >= ? AND e = 'search' AND ${J("n")} = 0 AND length(${J("q")}) >= 3 GROUP BY k ORDER BY n DESC LIMIT 30`);
  const picks = await q(`SELECT ${J("to")} AS k, COUNT(*) AS n FROM events WHERE day >= ? AND e = 'pick' GROUP BY k ORDER BY n DESC LIMIT 15`);
  const filters = await q(`SELECT ${J("f")} AS k, COUNT(*) AS n, ROUND(AVG(${J("n")})) AS found FROM events
    WHERE day >= ? AND e = 'filter' AND ${J("f")} <> '' GROUP BY k ORDER BY n DESC LIMIT 20`);
  const filterUse = (await q(`SELECT COUNT(*) AS n,
      SUM(${J("f")} LIKE '%kje=%') AS place, SUM(${J("f")} LIKE '%vrsta=%') AS kind, SUM(${J("f")} LIKE '%leto=%') AS year,
      SUM(${J("f")} LIKE '%m2od=%' OR ${J("f")} LIKE '%m2do=%') AS size, SUM(${J("f")} LIKE '%cenaod=%' OR ${J("f")} LIKE '%cenado=%') AS price
    FROM events WHERE day >= ? AND e = 'filter'`))[0] || {};
  const features = await q(`SELECT e || CASE WHEN e = 'tab' THEN ': ' || ${J("v")} WHEN e = 'link' THEN ': ' || ${J("w")} ELSE '' END AS k,
      COUNT(*) AS n FROM events WHERE day >= ? AND e IN ('tab', 'building', 'photo', 'streetview', 'link', 'pick', 'search', 'filter')
    GROUP BY k ORDER BY n DESC`);

  // page kinds from the address: /obcina/, /obcina/kraj/, /obcina/kraj/ulica/
  const SPECIAL = { "/": "domača stran", "/zemljevid/": "zemljevid", "/lestvice/": "lestvice", "/o-podatkih/": "o podatkih" };
  const kindOf = (p) => SPECIAL[p] || ["?", "občina", "kraj", "ulica"][Math.min(3, p.split("/").filter(Boolean).length)];
  const kinds = {};
  for (const r of pages) {
    const k = (kinds[kindOf(r.path)] ||= { views: 0, secs: 0, depth: 0, w: 0 });
    k.views += r.views;
    if (r.secs !== null) { k.secs += r.secs * r.views; k.depth += r.depth * r.views; k.w += r.views; }
  }
  const total = perDay.reduce((a, r) => a + r.views, 0);

  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const table = (title, head, rows, note = "") => `<section><h2>${title}</h2>${note ? `<p class="note">${note}</p>` : ""}
    <table><thead><tr>${head.map((h, i) => `<th${i ? ' class="n"' : ""}>${h}</th>`).join("")}</tr></thead><tbody>${
      rows.length ? rows.map((r) => `<tr>${r.map((c, i) => `<td${i ? ' class="n"' : ""}>${c}</td>`).join("")}</tr>`).join("")
        : `<tr><td colspan="${head.length}" class="note">Ni podatkov.</td></tr>`}</tbody></table></section>`;
  const link = (p) => `<a href="${esc(p)}">${esc(p)}</a>`;
  const secs = (s) => (s === null || s === undefined ? "–" : s >= 60 ? `${Math.floor(s / 60)} min ${Math.round(s % 60)} s` : `${Math.round(s)} s`);
  const choose = [7, 30, 90, 365].map((d) => d === days ? `<b>${d} dni</b>` : `<a href="?key=${esc(url.searchParams.get("key"))}&days=${d}">${d} dni</a>`).join(" · ");

  const html = `<!doctype html><html lang="sl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Statistika – cenenepremicnin.si</title><style>
body{margin:0;background:#15263a;color:#e8eef4;font:15px/1.5 "Nunito Sans",system-ui,sans-serif}main{max-width:1000px;margin:0 auto;padding:24px 20px 60px}
h1{font-weight:300;font-size:34px;margin:0 0 4px}h2{font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin:40px 0 8px}
a{color:#74d8cb}.note{color:#8699ae;font-size:13px;margin:0 0 8px}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{padding:7px 12px 7px 0;text-align:left;border-bottom:1px solid rgba(232,238,244,.09)}th{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:#8699ae}
.n{text-align:right}.big{display:flex;gap:40px;flex-wrap:wrap;margin:24px 0}.big b{display:block;font-size:40px;font-weight:200}.big span{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:#3cc6b5}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:0 40px}</style></head><body><main>
<h1>Statistika</h1><p class="note">Zadnjih ${choose}. Obiskovalci, viri in hitrost strani so tudi v Cloudflare Web Analytics.
Brez piškotkov in identifikatorjev: števila so ogledi in dejanja, ne ljudje.</p>
<div class="big"><div><span>Ogledi strani</span><b>${total}</b></div>
<div><span>Iskanja</span><b>${perDay.reduce((a, r) => a + r.searches, 0)}</b></div>
<div><span>Filtri na zemljevidu</span><b>${filterUse.n || 0}</b></div></div>
${table("Po dnevih", ["Dan", "Ogledi", "Telefon", "Iskanja", "Filtri", "Čas na strani"],
    perDay.map((r) => [r.day, r.views, `${r.mob ?? 0} %`, r.searches, r.filters, secs(r.secs)]))}
${table("Vrste strani", ["Vrsta", "Ogledi", "Čas na strani", "Prebrano do"],
    Object.entries(kinds).sort((a, b) => b[1].views - a[1].views).map(([k, v]) =>
      [k, v.views, secs(v.w ? v.secs / v.w : null), v.w ? `${Math.round(v.depth / v.w)} %` : "–"]),
    "Prebrano do: kako daleč navzdol so v povprečju prišli.")}
${table("Najbolj obiskane strani", ["Stran", "Ogledi", "Čas", "Prebrano do"],
    pages.filter((r) => r.views).sort((a, b) => b.views - a.views).slice(0, 30).map((r) => [link(r.path), r.views, secs(r.secs), r.depth === null ? "–" : `${r.depth} %`]))}
<div class="cols">
${table("Od kod pridejo", ["Stran", "Ogledi"], refs.map((r) => [esc(r.k), r.n]))}
${table("Države", ["Država", "Ogledi"], countries.map((r) => [esc(r.k || "?"), r.n]))}
</div>
${campaigns.length ? table("Kampanje (utm_source)", ["Vir", "Ogledi"], campaigns.map((r) => [esc(r.k), r.n])) : ""}
<div class="cols">
${table("Kaj iščejo", ["Iskanje", "Krat", "Zadetkov"], searches.map((r) => [esc(r.k), r.n, r.found]))}
${table("Iskanja brez zadetka", ["Iskanje", "Krat"], missing.map((r) => [esc(r.k), r.n]),
    "Kraji ali ulice, ki jih ljudje iščejo, pa jih ni: tipkarske napake, drugačna imena ali kraji brez prodaj.")}
</div>
${table("Kaj odprejo iz iskanja", ["Stran", "Krat"], picks.map((r) => [link("/" + r.k.replace(/^\//, "")), r.n]))}
${table("Filtri na zemljevidu", ["Filtri", "Krat", "Prodaj"], filters.map((r) => [esc(decodeURIComponent(r.k)), r.n, r.found]),
    `Uporaba: kraj ${filterUse.place || 0}, vrsta ${filterUse.kind || 0}, leto ${filterUse.year || 0}, velikost ${filterUse.size || 0}, cena ${filterUse.price || 0}.`)}
${table("Uporaba funkcij", ["Dejanje", "Krat"], features.map((r) => [esc(r.k), r.n]),
    "tab: zavihek stanovanja/hiše · building: odprta stavba na zemljevidu · photo: slika stavbe v tabeli · link: kateri del strani vodi naprej")}
</main></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
