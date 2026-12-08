// What visitors do on the site, for improving it: page views, searches, map filters, tabs, photos, time on page.
// Sent to /api/e (functions/api/e.js, stored in D1, shown at /api/stats). No cookies, no ids, nothing stored on the
// device: each event stands alone, so it says what was done, never who did it.
(() => {
  const mobile = matchMedia("(max-width: 640px)").matches ? 1 : 0;
  const path = location.pathname;
  const send = (e, props = {}) => {
    try {
      navigator.sendBeacon("/api/e", JSON.stringify({ e, p: path, m: mobile, ...props }));
    } catch (err) { /* statistics must never break the page */ }
  };
  window.track = send;

  // where the visitor came from: only another site's host name, never the full address
  let ref = "";
  try {
    const r = document.referrer && new URL(document.referrer);
    if (r && r.hostname !== location.hostname) ref = r.hostname.replace(/^www\./, "");
  } catch (err) { /* no referrer */ }
  const q = new URLSearchParams(location.search);
  send("view", { ref, src: q.get("utm_source") || "" });

  // chart tabs (flats / houses)
  document.addEventListener("change", (ev) => {
    if (ev.target.name === "kind-tab") send("tab", { v: document.querySelector(`label[for="${ev.target.id}"]`)?.textContent || "" });
  });
  // links: which sections people use, and the next place they open
  document.addEventListener("click", (ev) => {
    const a = ev.target.closest && ev.target.closest("a[href]");
    if (!a) return;
    const where = a.closest(".links") ? "nearby" : a.closest(".places") ? "places" : a.closest(".rank") ? "rank"
      : a.closest(".maplink") ? "maplink" : a.closest(".crumbs") ? "crumbs" : a.closest(".results") ? "" : a.closest("footer") ? "footer"
      : a.closest("header") ? "menu" : "";
    if (where) send("link", { w: where, to: a.getAttribute("href").slice(0, 120) });
    if (a.href.includes("google.com/maps")) send("streetview");
  }, true);

  // how long the page was looked at and how far down it was read, sent once when the visitor leaves
  const start = Date.now();
  let deepest = 0, sent = false;
  const depth = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    deepest = Math.max(deepest, h > 0 ? Math.round(100 * scrollY / h) : 100);
  };
  addEventListener("scroll", depth, { passive: true });
  depth();
  addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && !sent) {
      sent = true;
      send("leave", { s: Math.min(3600, Math.round((Date.now() - start) / 1000)), d: deepest });
    }
  });
})();
