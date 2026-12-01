# Feature: the Series world

Objective: the Series world of Explorar stops being locked. Its catalog is the scripted shows of TVmaze outside the Dramas world (ADR-0046), divided by country like Dramas. Dramas also gains Thailand, Taiwan and Hong Kong.
Branches: `feat/dramas-tailandia-taiwan-hong-kong` (T1), `feat/catalogo-series` (T2), `feat/mundo-series` (T3, T4) · Delivery: `ask-on-risk`, chain `stacked-to-main` (reused from `explorador-mundos`, not asked again) · Test runner: Vitest in `apps/api` (database tests need Docker) and `apps/web`, Playwright in `apps/e2e`.

## Specs

- S1 (L1): "sumémoslos al mundo Dramas". The answer to «Tailandia (1.249 series), Taiwán (221) y Hong Kong (164) hoy caerían en Series, aunque por género son dramas asiáticos. ¿Los sumamos al mundo Dramas o los dejamos en Series?». Thailand, Taiwan and Hong Kong are countries of the Dramas world: loaded, filtered by `origin`, and with a door on the map and a tile in the world.
- S2 (L1): "Y dividamos el mundo series por nacionalidad como en dramas." The Series world is entered and filtered by country the way the Dramas world is: country doors on the map, country tiles in the world, one country at most.
- S3 (L2): "vamos con esos seis". The six, as presented: «Estados Unidos (6.157), Reino Unido (3.756), España (417), México (444), Turquía (845) y Francia (1.132). El resto quedaría accesible por búsqueda y por «todas», sin puerta propia.» Country codes `US`, `GB`, `ES`, `MX`, `TR`, `FR`, in that order.

Assumptions, not asked by the user:

- A1. Series are stored in the same `drama` table: same source, same licence (CC BY-SA), same loader and database role. A world is derived when reading, not stored. Dramas world: country in KR, JP, CN, TH, TW, HK, or no country and language Korean, Japanese, Chinese or Thai. Series world: every other row.
- A2. The loader takes every show of type `Scripted`, with no cut by popularity. The order by `weight` keeps the poor rows last.
- A3. A series belongs to a country only by the country of its network or platform. A series without country has no origin and shows only with no country taken (told to the user before S3: «solo aparecerían en «todas»»).
- A4. `GET /api/v1/dramas` and `/api/v1/dramas/genres` serve the Dramas world only; `GET /api/v1/series` and `/api/v1/series/genres` serve the Series world with the same shapes. `GET /api/v1/dramas/by-ids` serves a show of any world, because marks point at any row of the table.
- A5. A series is marked with the existing drama marks, so it shows in "Mi lista" and in the card where dramas show today. No new list, tab or statistic for series.
- A6. Series replaces the locked row in the genre crossing and in the search across worlds, with the genre names of the dramas (both come from TVmaze).
- A7. Tags of the new countries of Dramas: «Lakorn», «TW-drama», «HK-drama». Series tiles show the country name and no tag.
- A8. Adult content stays out of Series as it does of Dramas (RF-11).

Checks: `pnpm --filter @acrux/api test`, `pnpm --filter @acrux/web test`, `pnpm typecheck`, `pnpm --filter @acrux/api openapi:check`, Biome on the changed files.

## Tasks

- [x] T1 · S1 · inline · Dramas with Thailand, Taiwan and Hong Kong: loader filter, `origin` of the API, doors, tiles, labels, tile grid, ADR-0046 point 7. RED seen on 4 tests of `tvmaze.test.ts` and 2 of `apps/web`; then 660 of 660 green in `apps/api`, 546 of 546 in `apps/web`, typecheck clean, OpenAPI up to date. Tiles measured from 320 to 1280 px on a throwaway page: no overflow. Playwright not run. Commit: see Log.
- [x] T2 · S2, S3 · inline · Catalog of series in the API: the loader keeps every `Scripted` show; browse and genres read one world; routes `/api/v1/series` and `/api/v1/series/genres`; `by-ids` serves any world; `origin` covers the twelve countries; OpenAPI and ADR-0046. RED seen on 18 tests (`tvmaze.test.ts`, `dramas.test.ts`); then 677 of 677 green in `apps/api`, typecheck clean in every package, OpenAPI regenerated, runbook updated. Not checked against production data: the load has to run first. Commit: see Log.
- [x] T3 · S2, S3 · inline · Series world in the web: client and hooks by world, the screen at `/series`, country tiles, six doors on the map, last world, labels in Spanish and English, e2e support. RED seen on 12 tests against the previous source (`client.test.ts`, `ExploreRoutes.test.tsx`, `MainNav.test.tsx`); then 556 of 556 green in `apps/web`, 13 of 13 in the e2e scripts, typecheck clean in every package, Biome clean on the changed files. Playwright not run; the tiles and the colour of the world not looked at in a browser. Commit: see Log.
- [x] T4 · S2 · inline with T3 · Series in the genre crossing and in the search across worlds, in place of the locked row. Same checks and commit as T3.

Route: T1 and T2 inline (one behavior each, no writer trigger). T3 and T4 were routed to one writer for the long-session backstop; the session closed first, and the next one had a clean context, so no writer trigger held and both ran inline (L6).
Forecast: about 120 authored changed lines for T1, 350 for T2, 600 for T3 and T4. One work-unit commit per task, one PR per branch, stacked to `main`.

## Log

- L1 (2026-12-01, user): "sumémoslos al mundo Dramas. Y dividamos el mundo series por nacionalidad como en dramas."
- L2 (2026-12-01, user): "vamos con esos seis"
- L3 (2026-12-01): evidence behind the feature. Coverage spike over the whole TVmaze index (385 pages, 91,661 shows): 43,515 scripted, 10,618 of them of Korea, Japan and China, 32,897 the rest (image 91 %, summary 77 %). Shows with `weight` of 70 or more: 8,311, summary 97 to 100 %. Without country: 4,377, of them 2,006 in English. Russia 4,829 and Ukraine 873 with a summary in about a third. 34 of 35 known titles present; «31 minutos» missing.
- L4 (2026-12-01): found while mapping. `GET /api/v1/dramas` with no origin serves every row of the table, so the series cannot be loaded before the routes read by world: both go in T2, in one commit. The load runs on Thursdays with 12,000 details a run and a limit of 330 minutes; about 33,000 new details take three runs, most popular first, and until then a series has no seasons, episodes or aliases.
- L5 (2026-12-01): T1 is commit `e306b1f` on `feat/dramas-tailandia-taiwan-hong-kong`. T2 is the commit after it, on `feat/catalogo-series`. Changed with T2 because the worlds ask for it: the test that expected a show of the United States in `GET /api/v1/dramas` with no origin now expects it out of the Dramas world. Receipt-driven development is off (global), so no native review ran.
- L6 (2026-12-01, user): "retoma donde quedo antes de que se cerrara la conex´ón ssh". The SSH connection closed with T3 and T4 open: their tests were in the tree, uncommitted, and no source was written. Resumed inline in a new session. T3 and T4 share one commit on `feat/mundo-series`, the one after `864c0a1`: the locked row leaves the map, the crossing and the search together, with its label and its styles, so the two do not split into commits that pass on their own.
- L7 (2026-12-01): choices made while writing, not asked by the user. The Series world takes the colour of the token `--color-status-watching` (blue): the palette has no third world colour. The labels of the six countries live in `dramas.origins`, next to the other six, because every screen that names a country reads that one list. `/series` ignores a country of the Dramas world in the address, and `/dramas` one of Series. On screens of 640 px or more the Series world takes the whole row of the map.
- L8 (2026-12-01, user): "sí, abre los tres PR". Slices, stacked to `main`: #186 holds `e306b1f` (T1, 167 changed lines, base `main`); #187 holds `864c0a1` (T2, 624, base `feat/dramas-tailandia-taiwan-hong-kong`); #188 holds `e9c55b7` (T3 and T4, 624, base `feat/catalogo-series`). #187 and #188 are over the 400-line budget and say why in their bodies. After each merge the next PR is retargeted to `main`.
