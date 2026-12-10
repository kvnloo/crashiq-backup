# CrashIQ deploy plan (PROPOSED, 2026-12-10)

Written by the PM session for the user. **Nothing here has been done.** Deploy waits for the user's yes
(docs/00, 2026-12-10). Every item marked **You decide** is the user's choice.

## Where things stand today
- **A beta is already running.** `https://crash.aitransportationtools.com` answers (health check 200, checked
  2026-12-10). It runs on the home PC from the checkout `repos/crashiq-live` on port 8310, behind the shared
  Cloudflare Tunnel, with one shared password (`deploy/windows/README.md`).
- **The beta is one change behind `main`.** It runs commit df04a46; `main` is baf4066 (SSAM match to FHWA, #491).
- **The beta still draws Esri's dark map**, not our own basemap.
- **The test gate is met.** The Oregon DOT Example 4-3 golden test (#360) has passed on `main` since 2026-11-03.
  Shipping was waiting on it; it now waits only on the user's yes.
- **End-to-end check, 2026-12-10** (branch `map/aitt-map-v1`, local California map, live data): three corridors
  (Crenshaw drawn on the map, Camino Capistrano, Sherman Way) went from Setup to the PDF and Excel files with no
  errors. Backend tests 1,358 passed, 2 skipped; frontend tests 128 passed.

## What "deploy" means here: three steps, each needs its own yes
1. **Update the beta to current `main`.** In `repos/crashiq-live`: `git pull`, then
   `deploy\windows\install.ps1`. Brings in #491. About 5 minutes; the beta restarts.
2. **Put our own basemap on the beta.** You chose the new map (route B, see "The map" below); it needs the package
   published first, which waits for your yes.
3. **Open it to paying users.** A different job: a rented server, accounts, billing and terms (see "Paid launch").

## Hosting
| | Beta (now) | Paid launch (decided 2026-11-10, #395) |
|---|---|---|
| Where | The home Windows PC, started at login by Task Scheduler | One rented Linux server with Docker (`deploy/docker-compose.yml`): CrashIQ + our own Overpass + HTTPS |
| Address | Cloudflare Tunnel, no open ports | The server's own address behind Caddy |
| Limits | Down when the PC sleeps, restarts or loses power | Sized in the runbook: 4 CPU, 8 GB RAM, 80 GB disk |
| Sign-in | One shared password | Needs real accounts (not built) |

## Domain
- `aitransportationtools.com` is on Cloudflare DNS. `crash.` points at the tunnel. `tiles.` and `map.` serve the map.
- A paid server needs `crash.` moved from the tunnel to the server. If it gets any other address, that address must
  be added to the tile host's allowed list first, or the map is blank.

## Data the app needs
All public, all downloaded by the app itself the first time a study needs them, except one:
- Crashes: CCRS from data.ca.gov (CHP). Fatal crashes: FARS.
- Streets: OpenStreetMap through the public Overpass servers (our own Overpass only on the paid server).
- Census TIGER roads and address ranges, Caltrans postmiles, Caltrans traffic counts (AADT).
- **By hand, once:** the NAD address file `nad_ca_r24.csv` (426 MB) copied into the data folder.
- Studies live in one SQLite file: `%LOCALAPPDATA%\crashiq\data` on the beta. **No backup is scheduled.** The
  runbook has the one-line backup command; someone has to run it or schedule it.
- Not in the product yet: the CMF Clearinghouse (PR #494 only loads it; nothing is shown to users).

## The map (aitt-map)
CrashIQ's own basemap comes from the `aitt-map` repo. Two things have to exist online: the **map files** (tiles,
fonts) and the **package** the app is built with.

| | Route A: PR #492 | Route B: branch `map/aitt-map-v1` |
|---|---|---|
| Package | `@aitt/map` v0.1.0, already public (tag on GitHub) | `@aitt/map` 1.0.0, **only a file on this PC**; the repo is at 1.1.0, not pushed or tagged |
| Map files | California file, already online at `tiles.aitransportationtools.com` | Built for the local map server; California file is the same one. The US pieces (17 GB) are not online |
| Works today | Yes on the beta address. Blank on `make serve` (:8000) and the Tester's ports until those are added to the allowed list | Only on this PC. The test server cannot install it, so it cannot be merged yet |
| What it needs | One change to the tile host's allowed list (a Cloudflare change) | Publish the package (push + tag), then point the app at the online California file |
| Code | Small swap; Leaflet stays | Both maps redrawn on the shared package; Leaflet and MapLibre removed from CrashIQ |

- **Decided (user, 2026-12-10):** the new map (route B) replaces the old one; the old map goes away; the back end
  stays as it is. Route A (#492, #493) is superseded. PR #496 checks the new map against the old one feature by
  feature (43 checks, all matching after two fixes).
- **Publishing route B needs, in order (each waits for your yes):** push the `aitt-map` repo and tag 1.x; change
  CrashIQ's `frontend/package.json` from the file on this PC to that tag; set the online addresses for the map file,
  fonts and icons (`VITE_MAP_BASEMAP_URL`, `VITE_MAP_FONTS_URL`, `VITE_MAP_SPRITE_URL`); put the fonts and icons on the
  tile host if they are not there. The California file is already online. The US pieces (17 GB) are over the tile
  host's free 10 GB, so they would cost money or stay off.
- **You decide:** the severity colours were checked for a dark map. On the light map the grey property-damage
  columns are fainter. The colour check should be repeated on the light map before it goes live.
- The tile host only answers a fixed list of app addresses (`aitt-map/docs/HOSTING.md`). Any new address has to be
  added there.

## Costs
| Item | Now | Note |
|---|---|---|
| Home PC, Cloudflare Tunnel | $0 | Electricity aside |
| Map files on Cloudflare R2 | $0 | Free up to 10 GB stored; about 5 GB used. The 17 GB US map would go over the free 10 GB: a small monthly storage charge, to be priced before uploading |
| Domain | Yearly renewal | Already owned |
| GitHub | $0 expected | **GitHub Actions was blocked on billing on 2026-11-12 and 2026-11-17** ("recent account payments have failed or your spending limit needs to be increased"). Runs work again as of 2026-12-01. Worth a look at the billing page |
| AI | $0 | Runtime AI is off (#55); agent work runs on the Max plan |
| Paid launch: server | Not priced here | Size is in the runbook; get the current price before deciding |
| Paid launch: payments | Not priced here | Card fees per sale |

## Accounts needed
- **GitHub** (`redhawkliger/crashiq`, private; Kevin `kvnloo` has write access).
- **Cloudflare** (DNS, the tunnel, R2 bucket `aitt-map`; R2 needs a card on file even when free).
- **Paid launch only:** a server host, a payments provider, an email sender for sign-in. None exist yet.
- No API keys are needed today. The beta password is typed by the user and kept on the PC only.

## Open blockers and loose ends
**Before updating the beta**
- None in the code. `main`'s last test run on 2026-11-12 never started (the billing block); it was restarted on
  2026-12-10 and should be green before the pull.

**Before our own map goes on the beta**
- Publish the package and set the online map addresses (above). Merge #496, then the new-map branch.
- Repeat the colour check on the light map.

**Open PRs**
- #494 (CMF load): one test fails on Linux (a line-ending fault in the test). Back with Engineering.
- #492 / #493 (basemap, route A): superseded by the new map; left open until you say to close them.
- #496 (new map matches the old one): waiting for another session's review; cannot reach `main` until the package
  is published.
- #310 (street-name cleaner): parked by the user until after shipping; conflicts with `main`.

**Decisions still with the user**
- #34: four Stage 4 defaults (buffer, AI spend cap, rate exposure, prices) are still marked for confirmation.
- #481: CMF Clearinghouse. Source and approval are decided; FHWA's terms for use in a paid product are not.
- #126: TIMS terms of use for a paid product.
- #384: how a hosted app gets the address-point data.

**Known faults and gaps**
- #417 (bug, open): the address-range lookup has no city filter.
- The Tester's scripted screen tests have fallen behind the app: 3 of 12 fail on `main` (a key-number tile that is no
  longer shown, a count that leaves out newer placement tiers, "—" shown where the test expects "0%"). They look like
  stale tests, not app faults; the Tester should confirm. The suite's `npm test` also only runs on a Mac.
- On branch `map/aitt-map-v1` one more screen test fails (the corridor step now has two "status" elements).
- No scheduled backup of the beta's studies.

**Paid launch only (none started)**
- Accounts and sign-in, billing, spend caps, terms of service, a security test (docs/00, "Paid launch" row).
- Data terms for a paid product: CMF Clearinghouse, TIMS, Esri tiles if they are still in use.
- Move to the rented server with our own Overpass.

## Order I propose
1. You say yes to step 1 (update the beta to `main`). Low risk.
2. You say yes to publishing the map package. Then the new map is merged and goes on the beta.
3. Tester refreshes the screen tests and re-runs the full check on the beta.
4. Paid launch is planned separately once the beta has the new map.
