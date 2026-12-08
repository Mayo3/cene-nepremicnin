-- Visitor events for /api/stats. Create with: wrangler d1 execute cenenepremicnin-stats --remote --file schema.sql
CREATE TABLE IF NOT EXISTS events (
  t INTEGER NOT NULL,        -- time, ms since 1970
  day TEXT NOT NULL,         -- YYYY-MM-DD (UTC)
  e TEXT NOT NULL,           -- view, leave, search, pick, filter, building, photo, streetview, tab, link
  path TEXT NOT NULL,        -- the page it happened on
  mob INTEGER NOT NULL,      -- 1 on a phone-sized screen
  country TEXT NOT NULL,     -- two letters, from Cloudflare
  props TEXT NOT NULL        -- the event's values as JSON
);
CREATE INDEX IF NOT EXISTS events_day ON events (day, e);
