# cenenepremicnin.si

A static website showing what flats and houses actually sold for in Slovenia, with a page for
every municipality, town and street. Listing sites show asking prices; this shows sale prices.

```sh
python build.py              # downloads GURS sales of the last 6 years, writes public/
python build.py out 3        # other folder, last 3 years
cd public && python -m http.server 8765   # preview at http://localhost:8765
```

Standard library only (Python 3.12+). Downloads are cached in `data/` for six days; a build takes
about half a minute once they are cached.

## Data

GURS, *Evidenca trga nepremičnin* (Javni geodetski podatki): public data under CC BY 4.0, which
allows commercial use with the source credited (every page's footer does this). Updated weekly,
with sales appearing a few months after the contract.

Kept: open-market sales of exactly one whole flat or house (a garage, parking space or storage
room may be included), with a price of at least €10.000, at least 12 m², and €300 to €20.000 per
m². Sales to family members are a separate deal type in the register and are left out; because most
sales are still marked "being checked", flats below 40% and houses below 30% of the municipality's
median €/m² are also left out (`CHEAP` in `build.py`). Each year's file also holds older contracts
registered late; only sales from the chosen years are kept. The public files have no floor or room
count.

**Privacy:** pages show street and house number but not the flat number, so a sale isn't tied
to a particular home. The register's buyers and sellers are not public and never appear.

## Pages

- `/` – search (streets, towns, municipalities; `search.json`), national figures and price chart,
  latest sales, municipalities, FAQ
- `/<municipality>/` – figures, comparison with Slovenia, price chart, towns, latest 150 sales
- `/<municipality>/<town>/` – figures, comparison with the municipality, price chart, streets, sales
  (latest 150 in big towns)
- `/<municipality>/<town>/<street>/` – every sale on the street, comparison with the town, price chart
- `/zemljevid/` – map and list of sales, filtered by place, kind, year, size and price. Filters are kept
  in the address (`?kje=koper/&vrsta=0&leto=2026&m2od=40&m2do=50`), so a search can be shared and place
  pages link to theirs. Dots are coloured by €/m² (`map.json`, `search.json`, `static/map.js`; MapLibre
  with OpenFreeMap tiles, free and keyless). A building's details show its Street View photo when
  `STREETVIEW_KEY` is set at build time, and always a link to Street View. Sale tables on all pages
  have the same photo behind a "Slika" button on each row (`static/photo.js`)
- `/lestvice/` – municipalities and towns ranked by €/m² over the last two years
- `/o-podatkih/` – where the data comes from and what is left out

Price charts are inline SVG bar charts drawn by `build.py` (by quarter where a place has 200+ sales, else by
year), coloured teal (cheaper) to yellow to coral (dearer); the surrounding area is drawn as faded bars, and tabs
switch between flats and houses. The look is a dark navy theme in Nunito Sans, self-hosted in `static/fonts/`
(SIL Open Font License); the map uses OpenFreeMap's dark "fiord" style.

Streets or towns with fewer than 3 sales get a page marked `noindex` and are left out of
`sitemap.xml`, so search engines see only pages with real content. Set `SITE_URL` to the site's
address for canonical links and the sitemap.

About 11,000 files: under Cloudflare Pages' 20,000-file limit per deployment.

## Publishing

`publish.ps1` downloads GURS's latest sales, builds the site and publishes `public/` and `functions/` to the
Cloudflare Pages project `cenenepremicnin` with wrangler (`wrangler.toml`). It runs on the owner's PC every Tuesday
from Windows Task Scheduler (task "cenenepremicnin weekly"), because since November 2026 GURS answers GitHub's
servers with 403 Forbidden. `.github/workflows/build.yml` still runs on GitHub (weekly and on pushes to
`build.py` or `static/`) and fails at the download, before it publishes anything; to stop it, remove its `schedule`
and `push` triggers (needs a GitHub login with the `workflow` scope) or disable it under Actions. Logs are in `logs/`.

Needs Python 3, `npm install -g wrangler` and `wrangler login` (Pages and D1 access), and two local files that git
ignores: `.streetview-key` (the Google Street View key for building photos; it is public in every page, so restrict it
to the site's address in Google Cloud and set a daily quota) and `.stats-key` (the password for the statistics page).

The site is at `cenenepremicnin.si` (Cloudflare, custom domain of the Pages project). Google Search Console has the
property `https://cenenepremicnin.si/`, verified by `static/google3cd5227193bf5580.html` (keep that file), with the
sitemap submitted.

## Statistics

- **Cloudflare Web Analytics** (enabled on the Pages project): visitors, pages, sources, countries, devices, speed.
  No cookies.
- **Own events** (`static/stats.js` → `functions/api/e.js` → D1 database `cenenepremicnin-stats`, table in
  `schema.sql`): page views, time on page and how far down it was read, searches and searches without a result,
  which result was opened, map filters, opened buildings, photos, chart tabs and which links lead on. No cookies, no
  ids, no IP addresses.
- **The page:** `https://cenenepremicnin.si/api/stats?key=<.stats-key>&days=30` (`functions/api/stats.js`).
  The password is the Pages secret `STATS_KEY`; set it with
  `printf '%s' "$(cat .stats-key)" | wrangler pages secret put STATS_KEY --project-name cenenepremicnin`
  and deploy again.
