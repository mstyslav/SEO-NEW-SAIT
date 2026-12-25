# Space Glass — SEO owner actions

Decisions and facts that only the business owner can provide. Updated: 2026-10-24. Tracked in [SEO-ROADMAP.md](SEO-ROADMAP.md) (ID in brackets). Do not publish anything below until verified.

| # | Priority | Status | Needed from the owner | Why it matters | Category |
|---|---|---|---|---|---|
| 1 | P1 | WAITING FOR OWNER | **Aluminium door prices** [R-030] — see checklist A | Competitors win search snippets with prices ("from 210 EUR/m²"); Space Glass shows none | Aluminium doors |
| 2 | P1 | WAITING FOR OWNER | **Real project cases with photos** [R-031] — see checklist B | No verified aluminium entrance-door or partition case exists; cases build trust and internal links | Aluminium doors, partitions |
| 3 | P2 | WAITING FOR OWNER | **Link-building decision** [R-033]: choose scenario A (0–3,000 UAH) / B (8,000–25,000 UAH) / C (30,000–90,000 UAH) — planning estimates for 3 months — and who makes contacts (suppliers, clients, publishers). Claude does not contact anyone | The 3-month plan is ready; execution needs owner approval and contacts | Authority |
| 4 | P2 | DONE | **Evidence backup** [R-035]: reports are in the private Google Drive folder `Space Glass / SEO / Reports / 2026` (owner-only). Optional: keep refreshing it after each task | Protects the 07.11 / 21.11 / 05.12 baselines | Repository |
| 5 | P3 | WAITING FOR OWNER | **GA4 internal/bot traffic filter** [R-024]: approve a GA4 admin change | Cleaner engagement data (China bots, team visits from Austria) | Analytics |
| 6 | P3 | WAITING FOR OWNER | **Shower tray model prices** [R-032] (per model, verified) | Enables product price markup later; not before | Shower trays |
| 7 | P3 | WAITING FOR OWNER | **Knowledge-article facts** [R-034] (10 topics) or approval to merge 10 articles | Removes thin generic articles | Knowledge |
| 8 | P3 | WAITING FOR OWNER | **Austria**: a reference case in Austria; e-mail domain decision (neutral/.at/.eu) [R-041] | Trust for the Austrian market | Austria |
| 9 | P3 | WAITING FOR OWNER | **Housekeeping** [R-025]: remove stale GSC sitemaps (dyshovi.*); delete saved Keyword Planner plan "План от окт. 24, 2026" in Google Ads | Tidiness only | Technical |
| 11 | P2 | DONE (partial) | **Winter garden price** [R-065]: minimum verified price (per m² or per project, VAT, what is included, Aluprof system) for aluminium winter gardens | Queries 'зимовий сад ціна / ціни / ціна під ключ' have no priced answer on the page; no price is published without this | Winter gardens | Owner stated "from 25,000 UAH/m²" on 2026-10-28; VAT/inclusions still unknown.

## Checklist A — aluminium door prices (R-030)
Answer each line; "unknown" is acceptable.
1. Minimum price for **cold** aluminium doors: ______ (currency, with/without VAT)
2. Minimum price for **warm** (thermal-break) aluminium doors: ______
3. Is the price **per m²** or **per unit** (what size is the reference door)? ______
4. Is **installation included**? ______
5. Do **Pivot** and **folding (Fold Line)** systems need **separate** prices? ______ If yes, minimum price for each: ______
6. How long are the prices valid / when will they be reviewed? ______
No price will be published without these answers.

## Checklist B — real project cases (R-031)
For each completed project (priority: aluminium entrance doors, then glass partitions):
1. Construction type and system (e.g. aluminium entrance door, Pivot / glass partition with door).
2. City and object type (house, shop, office…).
3. Confirmation that it is a completed Space Glass project and permission to show it.
4. 5–12 real photographs (originals, no stock images).
5. Verified technical details (dimensions, glass, profile, hardware) only if known.
No project will be invented or filled in from assumptions.
| 10 | P2 | WAITING FOR OWNER | **Paid-link status** [R-047]: was the DIPFO article (dofollow, anchor "скляні перегородки на замовлення") paid? was the uba.top listing paid? | Paid links that pass ranking credit should carry rel="sponsored"; decides whether to ask the publisher for the attribute | Authority |

## LED mirror catalog and unified cart (R-071, R-072)
Decided by owner 2026-11-03: supplier photos allowed (stored locally); retail price = purchase price + agreed markup (not stated in this public repo); manual price updates; one unified cart for UA/RU only.
1. **Control CRM website-order endpoint (decided: add it).** Implemented in the CRM repo (SpaceGlassControlBot, local branch `feat/website-order-intake`, not pushed): signed `POST /website/api/orders`, migration 063. Before deploy set Cloudflare secrets: CRM worker `WEBSITE_ORDER_SECRET` (new random string; optional `SITE_ORDERS_CHAT_ID` = the lead group id, otherwise the first ALLOWED_CHAT_IDS group is used) and the website Worker `CRM_ORDERS_URL` (https://<crm-domain>/website/api/orders) + `CRM_ORDERS_SECRET` (the same string). Deploy the CRM first (its workflow applies migration 063), then the site. No test order was sent to production: do one real order together and check the deal, the note and the Telegram message.
2. Review the local preview (catalog, AGNES, cart UA/RU) and approve going live (remove noindex, add to sitemap, link from the /dzerkala/ hub, deploy).
3. Purchase prices reach the Worker only through the secret `LED_MIRRORS_PRICES` (set on 2026-11-03; compact numeric table, never in Git or in the build). To update prices: `npm run led:build -- <supplier-catalog.json> --markup <factor>` then `npm run led:publish` (needs the local, gitignored worker/private files). If the secret is missing the calculator and orders answer a controlled error (no fake prices). `.dev.vars` is local only; CART_ORDER_DRY_RUN must never be set in production.
4. The old 'від 3 990 грн' on /dzerkala/led-dzerkala/ (title, R-069 protected until 2026-11-11), src/data/mirror-catalog.ts, ru/mirror-catalog.ru.ts and mirror-types.ts equals the supplier's price; the catalog shows the retail 'від 4 389 грн'. Approve changing those pages.
5. Price update: re-collect supplier catalog -> `npm run led:build -- <file> --markup <factor>` -> `npm run test:led-mirrors && npm run test:cart` -> build -> deploy.

## Shop (R-073)
1. Review the local preview (/shop/, /shop/mirrors/led/, a model page, UA and RU, mobile) and approve. Nothing is indexed: all /shop/ pages are noindex and outside the sitemap.
2. Decide when to index the shop (remove noindex, add to the sitemap, add hreflang to the sitemap files) — a separate approval; R-069 freeze ends 2026-11-11.
3. Decide on the home-page block «Готові вироби Space Glass» (prepared only: /shop/preview-home-block/) — the home page was not changed.
4. Showers and partitions: send real products (names, sizes, prices, photos) when ready; until then the pages say honestly that there are none.
5. Warranty and delivery terms per product are not invented: the pages tell the visitor that the manager confirms them. Send the real terms to show them.

## Shop: catalog order and Merchant Center (R-073)
1. **Default order:** you asked to move the first rectangular mirror (in the current order that is **COMO**, position 2; other rectangles: BUFFALO 3, GARDA 5, MELVIN 7, NESS 8, …) to the end of the second row. Please confirm the model and the layout (3 per row = position 6, 4 per row = position 8, 2 per row = position 4). Not changed until confirmed.
2. **Merchant Center questions:** see `docs/MERCHANT-CENTER-READINESS.md` §6 (availability/handling time, brand, GTIN/MPN, condition, shipping, returns, payment, photo rights, price/feed owner).
3. **Launch order:** `docs/SHOP-LAUNCH-CHECKLIST.md`.

## Shop — questions from final QA (TASK 101)
- GALAXY NGC 4567 vs GALAXY NGC 4567 SINGLE and GALAXY FNGC 4567-8 vs ...-8 SINGLE: the supplier data is identical apart from the name and photo count. What does SINGLE mean (one panel? different product)? Until answered both stay as separate products.
- The 4 models without any light (TURMALINE, BRITANNIC, ARK ROYAL, DREADNOUGHT) live under /shop/mirrors/led/{slug}/. Keep the URLs, or move them to a neutral URL with 301 before any indexing?
- Brand/own-production wording, availability, shipping, returns, warranty: still needed before a Merchant feed (see docs/MERCHANT-CENTER-READINESS.md).

## 2026-11-05 — AI crawlers (R-075)
Check in the Cloudflare dashboard (Security → Bots / AI Crawl Control) that GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot and ClaudeBot are NOT blocked: a Cloudflare block overrides robots.txt and would stop ChatGPT from seeing the site.

## R-077 — Google Business Profile and local NAP
Answered 2026-11-08: Odesa GBP exists (https://maps.app.goo.gl/S3w2vf8rvyhseDXP8); Kyiv and Lviv profiles are not created yet; hours 10:00-18:00 for all offices; one company phone; general Google reviews are shown on city pages.
Open owner actions:
1. Create and verify Google Business Profiles for Kyiv (вул. Лауреатська, 8) and Lviv (вул. Кульпарківська, 144), then send the profile links so they can be added to the site (field `gbpUrl` in src/data/markets.ts).
2. Confirm the working days for 10:00-18:00 (the site assumes Mon-Fri).

## Project data to verify (found while preparing R-078)
- Project `sklyani-peregorodky-u-garderobnu-v-m-odesa` has city "Київ" but "odesa" in its slug: confirm the real city. It was not used on the Kyiv page.
- Lviv has only one interior partition project (wardrobe) and three shower partitions. Real Lviv office/interior partition cases (R-031) would strengthen the page.

## udigital audit (R-084, 2026-11-12) — what we need from the owner
1. Ask the agency (udigital) for: (a) the list of missed queries with frequency (CSV), (b) screenshots/links behind "links not configured" on /ru/contacts/, (c) the list of bad-anchor links.
2. Export the Ahrefs backlink anchors (last 12 months) for the toxic-anchor review; any disavow only on your explicit decision.
3. After deploy: submit /sitemap/ and /ru/sitemap/ in Google Search Console (we do not touch GSC ourselves).

## Frameless glazing configurator (R-085)

- [ ] Hardware prices (USD per piece) still missing in `src/pricing/configs/glazing-hardware.json`: solid knob Ø32, ring knob Ø45, stainless disc Ø45, bar 450, bar 600, latch, key lock, 25 mm overlap. Confirm which handle types are really supplied. Set on 2026-12-25: fixator short/long $25 per piece, counted as two per sliding wall (left and right, per the assembly scheme; confirm), second profile between sashes $30 per joint. Missing ones show "price to be confirmed" and add nothing.
- [ ] Configurator surcharges to confirm (`src/pricing/configs/glazing-finishes.json`): bronze/graphite +60 USD/m2, matting +25, RAL painted profile +25. Supplier name, IBAN and tax ID are printed on the offer (owner approved publishing them, 2026-12-25). Offer numbers from the website use the time of day, not the CRM counter.
- [ ] Configurator, confirm: SLIDING SLIM stays at 900 mm per sash (catalog limit); catalog pages of SLIDING NEXT still say 1100 mm while the configurator allows 1200 mm; how the supplier's details should reach the offer (they are not published in the public site code).
0. ATRIUM and MOMENTUM in the configurator: confirm size and sash limits and give tariffs (now price on request). Confirm the offer terms (14 days, 2 years warranty).
1. Deployed 2026-12-25 with owner approval. Review it on a real phone and send remarks.
2. Confirm tariffs for systems shown as "price on request": SLIDING MAX SLIM, TIARA TWIN, GILIOTINA MONO / TWIN.
3. Decide surcharges (if any) for tinted / satin glass, profile colour and handles - they do not change the price now.
4. Confirm the glass colours, profile colours and handle types offered are really available for every system.
5. Give the tariff for fixed glazing (shown as "price on request") and confirm that shaped layouts (L, U, 4 walls) are priced as the sum of wall areas, with no corner or post surcharge (roof, posts and corner profiles are not included).
6. Decide how much price to show publicly (owner idea 2026-12-25: keep competitors from using it). Today the rates are in the page code, in other pages' "from" price blocks and in this public repository, so hiding only the configurator total would not protect them.
- Configurator fixators (2026-12-25): sold as a set of one short and one long per opening. Confirm for opening from the centre (3+3, 5+5), where both end sashes are drawn on the same track.
- Configurator colour (2026-12-25): in SLIDING SLIM and SMART silver is standard and anthracite costs extra. Give the surcharge per m2 (now shown as price to be confirmed).
