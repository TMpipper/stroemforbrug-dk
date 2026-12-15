@AGENTS.md

# CLAUDE.md — stroemforbrug.dk

## Project

**Strømforbrug.dk** — et site af **Elpriser.dk** (ejerens beslutning 2026-10-11): apparaternes strømforbrug, hvad det koster, og hvornår på
dagen det er billigst at bruge dem. Next.js 16 (App Router) + React 19 + TypeScript (strict) + Tailwind v4, ISR 300 s. Ingen database:
forbrugstallene er TypeScript, **hver pris kommer fra el-feed** (Elpriser.dk's feed) ved visningen. Vercel-projekt `stroemforbrug-dk`, scope
`mondomedia`, GitHub `TMpipper/stroemforbrug-dk`.

## Commands

```bash
npm run dev            # Dev server (Turbopack); .env.local skal have EL_FEED_URL
npm run build          # prebuild (audit-upstream, audit-feed, prices-updated) → next build → postbuild (alle HTML-audits)
npm run audit          # lint + alle audits inkl. audit-mobile (Playwright mod next start)
npm run deploy         # rm .next → vercel pull → vercel build --prod → npm run audit → vercel deploy --prebuilt --prod
npm run post-deploy    # indexnow
npm run feed-sync      # henter kontrakt/klient/regelsæt/marginalpris/widget fra ../el-feed (EL_FEED_DIR); UPSTREAM.json låser dem
npm run prices         # udskriver byggets priser fra feedet
```

**Deploy sker kun via CLI** (`vercel.json` har git-deploy slået fra) — lokalt med `npm run deploy` eller fra GitHub Actions
(`.github/workflows/deploy.yml`: ved push til main og hver morgen 05:30 UTC; kræver repo-hemmeligheden `VERCEL_TOKEN`).

## Familien (undtagelsen fra "sites linker aldrig til hinanden")

- Links til **elpriser.dk er tilladt og dofollow** — bomærke + »En del af Elpriser.dk« i header og footer (`brand/Logo.tsx`,
  `data-family-link`), `parentOrganization` i Organization-schemaet, Elpriser.dk's kort som iframe (`components/widget/ElpriserWidget`).
- Links til ALLE andre egne domæner (elselskab.dk, elselskaber.dk, billigste-elselskab.nu, tjekelregning.dk, elleverandoer.dk,
  elselskabdanmark.dk) er forbudt; `audit-claims` fejler på dem.
- Vinklen er forskellig fra Elpriser.dk's 36 apparatsider: her **forbrug + tidspunkt** ("Strømforbrug for en X: kWh, pris pr. gang og
  billigste tidspunkt"), dér pris pr. time og husstandens regning. H1'er må ikke spejle Elpriser.dk's "Hvor meget strøm bruger en X?".

## Elpriser.dk-appen — app-only exception (owner, 19 Oct 2026)

- Kittet kommer fra el-feed (`npm run feed-sync`): `src/lib/feed/app-promo.ts`, `src/components/app-promo/*`, `public/app-promo/*`,
  `scripts/audit-app-promo.mjs` — rettes ALDRIG her. Sitets egne filer: `src/lib/app-promo-site.ts` (nøgle `stroemforbrug`, app-side `/app/`),
  `:root`-aliasblokken `--app-promo-*` i `globals.css`, `scripts/app-promo.config.json`.
- Links til `https://elpriser.dk/app/` (brandede ankre, followed) må KUN stå i et `data-family-app`-træ (promoerne, footerens
  `AppFooterLinks`, app-siden). Ingen links til søstersitene — stadig forbudt (`audit-claims`).
- Placeringer: **stribe** (`cheapest-hours`; `generic` på apparater, der kører hele døgnet) over beregneren på alle apparatsider (fra 3. nov. 2026), under `BestTimeToday` på
  `/varmepumpe/`, under beregneren på `/beregner/`, under `PriceBasis` på `/hvad-koster-det-at-lade-en-elbil/`, under kortet på `/elpriser/`;
  **bånd** før `FaqBand` på de tunge apparater (`HEAVY_RUN` + `/varmepumpe/`); **kort** nær slutningen af `/app/`. Striben bærer Safaris
  smart-banner. `AppClickTracker` i root-layoutet (`app_click` via Vercel Analytics).
- 3. nov. 2026 (ejeren: »push the app even more … with the popup as well«): striben står via `src/components/app-popup/AppStrip.tsx`
  (kittets stribe + sitets **laptop-popup** `AppPopup`, porteret fra Elselskaber.dk f1941ae; lg + mus, 8 s eller én skærms rul, × / Esc
  huskes 14 dage i `elpriser-app:popup:v1`, Vercel-event `app_popup`). Nye striber lige under `QuickAnswer` på husstand (5), guiderne
  (`/stromslugere/`, `/gennemsnitligt/`, `/standby/`, `/sparetips/`, `/spare-paa-stroemmen/`, `/hvad-koster-en-kwh/`), under beregneren på
  varmepumpetyperne, under `PriceBasis` på `/apparater/` og ved dagens timer på forsiden. `audit-widget` kræver striben på dem alle og
  præcis én popup pr. stribe. Samme dag (ejeren): apparatsidernes stribe flyttet OVER beregneren (`apparat-top`, ~1–2 skærme nede i stedet for ~3,8) — eneste undtagelse fra reglen nedenfor.
- **22. nov. 2026 (ejeren: ~4 promoer pr. apparatside)** — erstatter 3. nov.-reglen for APPARATSIDERNE: ingen stribe/popup, ingen
  Elpriser.dk-iframe og ingen `SwitchCta` på `[apparat]`; i stedet ét `AppPromo band` (`apparat-tail`) før FAQ'en på ALLE apparatsider.
  Tilbage: annoncebjælken, beregnerens elaftale (under resultatet), båndet og `PartnerCta`. Kortet (iframe) kun på `/`, `/elpriser/`,
  `/varmepumpe/`. Kampagneenhederne (CampaignBar/CampaignCard) følger kampagnen. `audit-widget` håndhæver det.
- **24. nov. 2026 (ejeren: »yes, do it«)**: én appens linje INDE i `BestTimeToday` på apparater, der kan flyttes (`bestTimeMode` = `window`,
  ~40 sider): `data-family-app data-app-line="tidspunkt"`, kittets ordlyd (»påmindelse før dagens billigste timer«), ingen tal,
  ingen `data-app-promo` (det er en linje, ikke en promo). Telefon → butikken (`tidspunkt:store`, Google Play via `data-android-href`),
  computer → `/app/` (`tidspunkt:app-page`). Grund: `apparat-top` gav flest app-klik (14 af 42, 25. okt.–24. nov.), før den blev fjernet
  22. nov. Mål `tidspunkt` mod den i Vercel Analytics efter 2–3 uger.
- **3. dec. 2026 (ejeren: »push the elpriser.dk app … on all the pages maybe with popup«, mens OK står, hvor det står; appen nr. 4 i
  Utilities)**: alle sider undtagen `noPromo`, `/soeg/` og `/app/` har laptop-popup'en, kittets bundbjælke (iPhone/Android) og Safaris
  smart-banner. Apparat- og modelsider via `src/components/app-popup/AppBand.tsx` (båndet før FAQ'en med `bar` + `AppSmartBanner` +
  `AppPopup`; `apparat-tail`, `model-tail`), kategorihubs via `AppStrip` efter tabellen (`kategori-tail`). OK's flader (kampagnebjælken,
  `CampaignCard`, `PartnerCta`) og beregnerens elaftale er ikke flyttet; popup'en viger, mens en af dem er på skærmen.
- Aldrig en promo over beregnerens elaftale (`data-calculator-deal`), intet bånd/kort over `SwitchCta` (`data-switch-cta`), og ingen promo
  under/inde i `PartnerCta` (`data-partner-cta`). Sitet har ingen pengesider; en fremtidig sammenligningsside skal bære `data-comparison`
  (config `comparisonMarker`) og stå i config `money`.
- `/app/` (»App til strømforbrug«): hvornår vask, opvask og elbil skal køre. Ingen tal i teksten, aldrig appens forbrugsskærm, ingen påstand om,
  at appen måler læserens eget forbrug.
- Audits: `audit-app-promo` (postbuild + `npm run audit`), `audit-widget` §5 (placeringerne ovenfor; promo på alle sider uden for `noPromo` og
  `/soeg/`, og popup + bundbjælke + smart-banner på hver side med en promo undtagen `/app/`),
  `/app/` er hub (ikke apparat) i `audit-widget`/`audit-unique`/`audit-seo`, og med i `audit-mobile`.

## Data layer

| File | Purpose |
|------|---------|
| `src/lib/feed/{types,client,compare,marginal,site-adapter}.ts` | **Kopier fra el-feed** (`npm run feed-sync`, sha256 i `UPSTREAM.json`, `audit-upstream` i prebuild). Rettes ALDRIG her — ret i el-feed, deploy, sync. |
| `src/lib/prices.ts` | **Sitets prismotor.** `getPrices()` = marginalpris DK1/DK2 (fælles regel `marginalFromFeed`), billigste rene varige aftale + typisk aftale pr. landsdel med `scopeText`, `savingPerKwh` (marginal mod marginal — den eneste krydsning). `tokenPrices()`, `calculatorPrices()`, `calculatorDeal()`. |
| `src/lib/hourly-today.ts` | `getToday(region)`: dagens timepriser fra feedets `timepris` → billigste/dyreste 3-timers vindue, gennemsnit, i morgen. |
| `src/lib/tokens.ts` | `{{pris_kwh}}`, `{{kr 2000}}`, `{{kr 4000 /md}}`, `{{oere 0,1}}` … `renderWith(t, html)`; `wrapTables()`; ukendte tokens bliver stående, så audit-prices ser dem. |
| `src/lib/cost.ts`, `src/lib/format.ts` | kWh × pris med **prisen som påkrævet argument**; dansk formatering (`formatKr`, `formatPrice`, `kr`, `krPerKwh`, `danishDate`, `withCurrentYear`). |
| `src/lib/pages.ts` | `pageMeta(path)`: udgivet/gennemgået pr. side (`RELAUNCH` = 2026-10-11). `src/lib/prices-updated.ts` (genereret i prebuild) = feedets dataalder, vises kun i grundlagssætningen. |
| `src/lib/partners.ts` | selskaberne med `/go/`-aftale + `PRODUCT_LINKS` (aftaler med deres eget /go/-slug = feedets produktslug, Enkel Energi 11. dec. og Ebbefos 15. dec. 2026). Aldrig grundlaget for "billigst". |
| `src/lib/appliances*.ts`, `appliance-insights.ts`, `home-insights.ts`, `sources.ts` | forbrugstal, afledte sektioner (pris som argument), husstande, verificerede kilder. |
| `src/lib/catalogue.ts` | **Kataloget** (22. nov. 2026): 16 kategorier (`CATEGORIES`, hubs fra 3 apparater: `/apparater/<slug>/`), én post pr. apparat (`metaOf`: kategori, `usage`, `hasEuLabel`, synonymer, motiv, `shiftable`), `calcModel()` (beregnerens kWh/år — `perYear` er påkrævet; de 43 gamle får `LEGACY_CALC`), `headingFor()` (H1 efter brug), `POPULAR_SLUGS`. Nye apparater bærer `meta` + `calculatorConfig.per/perYear` selv. |
| `content/routes.json` + `src/lib/routes.ts` | **Den ene liste** over topniveau-ruter, der ikke er apparater (`reserved`), og permanente `redirects` (next.config.ts). [apparat], sitemap, OG og audit-seo/-unique/-widget læser den; audit-seo fejler, hvis en mappe i `src/app` mangler. snapshot-urls tillader, at en omdirigeret URL forlader registret. |
| `src/lib/models.ts` + `src/content/modeller/` | **Modelsider** (ejeren 22. nov. 2026): én fil pr. modelfamilie, side på `/<apparat>/<model>/` (`[apparat]/[model]/page.tsx`). Kun officielle tal (producentens 230 V-målinger, batteri-Wh, energimærke) med kilde; årsforbrug = `PROFILES[apparat]` × watt, pris pr. opladning = Wh ÷ opladerens effektivitet — regnet, aldrig skrevet. ~150 udvalgte bestsellere, **ingen forhandlerlinks** (ejerens valg; `check-model` fejler på forhandlernavne). Apparatsiden linker ned via `ModelLinks`. `scripts/check-model.mts --all` kører i postbuild. |
| `src/content/apparater/` | Nye apparater fra 22. nov. 2026: én fil pr. apparat + `index.ts`; tjek med `npx tsx scripts/check-appliance.mts <slug>`. |
| `src/lib/search.ts`, `search-index.ts` | Søgningen: ren scorer (normalisering æ/ø/å, stemmer, tastefejl) + indekset (apparater, hubs, guider) på `/api/soeg/`; `SearchBox` (header, skuffe, forside, hubs), `/soeg/` (noindex, virker uden JS). Ingen hit → Vercel-event `search_no_result`. |

## Pages & components

- Kromme: `layout/{Header,MobileNav,DisclaimerBar,Footer,nav}`, `brand/Logo` — Elpriser.dk's, tilpasset. Én annonceoplysning (bjælken + dialog).
- Byggesten: `marketing/{PageHero,FaqBand,FaqList,WhoHowWhy,AuthorBox,Breadcrumb,Wave,EditorByline,SectionHeading}`, `ui/{Table,Callout,Chip,Badge,CheckList}`, `visuals/*` (kodetegnede motiver, `lib/visuals/defaults.ts`).
- Apparatside `[apparat]/page.tsx`: PageHero (Forside › Apparater › kategori › apparat, H1 fra `headingFor`) → QuickAnswer → nøgletal →
  `ForbrugBeregner` (`calcModel`, priser som props, DK1/DK2) → `PriceBasis` → **`BestTimeToday`** (window / always-on / use-time) → prosa
  (`renderWith` + `wrapTables`) → `ApplianceInsights` → energimærker (kun `hasEuLabel`) → modeller → »Flere i <kategori>« → `AppBand`
  → `FaqBand` → `WhoHowWhy` (den ENE kildeliste) → `AuthorBox`.
- Kategorihubs `/apparater/[kategori]/` (fra 3 udgivne apparater; i sitemap og i headerens »Apparater«-menu), finderen `/apparater/` (filter + kategoriankre), søgning `/soeg/`. Apparatsiden har »På denne side« (`PageToc`) med ankrene `beregner`, `bedste-tidspunkt`, `forbrug`, `energimaerker`, `modeller`, `relaterede`, `spoergsmaal`.
- `isPublished()` = `isLive()` (dansk dag) siden 22. nov. 2026.
- Nye sider 2026-10-11: `/elpriser/` (to kort + "hvad koster én gang i dag"), `/apparater/` (indeks), `/metode/`.
- `PriceBasis` står én gang på hver prisside: grundlagssætningen + `data-dk1/dk2/dk/...`, som `audit-prices` læser i den byggede HTML.

## Rules (fejler bygget)

- **Computed, never typed**: ingen "x,xx kr./kWh" eller kr.-beløb ved siden af et kWh-tal i kilden; tokens eller udtryk. OG-kort bærer ingen pris.
- Marginal (apparat) og all-in (regning) blandes aldrig; superlativer står med omfang i samme sætning; ingen "grøn strøm"; ingen "Kilde:"-linje i designet.
- **Dagens pris (ejeren 3. dec. 2026: »Why is it not the correct hour prices on all the pages?«)**: `getPrices().marginal` er døgnets
  gennemsnit af timepriserne (`getToday`, samme tal som tidspunkt-blokken) + månedens median-tillæg, med `day` = datoen; uden dagens
  timer falder den tilbage til månedens skøn (`day: null`). `monthMarginal` (feedets fælles regel) bruges KUN til aftalerne og
  `savingPerKwh`/`calculatorDeal`, så ingen besparelse regnes på én dags pris. Etiketter: `priceWhen()` (»snit for 3. december 2026«),
  `priceIn()` (»i dag«), `pricePeriodWord()` (»dagens«) i `format.ts`; `renderWith` gør »månedens elpris« til »dagens elpris« og
  »ved {{pris_kwh}}« til »ved dagens elpris på …«. `audit-prices` efterregner dagens pris mod feedets timepris (`data-day`).
- **»elpris.dk« kun som kilde (ejeren, 2. nov. 2026).** Navnet står aldrig i synlig tekst, overskrifter, linktekst, tabelceller,
  title/alt/aria, meta, OG/JSON-LD eller FAQ — sig »alle elselskaber i Danmark«, »selskabets egne priser« eller »de priser, selskabet
  har indberettet til Forsyningstilsynet«. Kun i Kilder-listen (`WhoHowWhy`, `<details id="kilder" data-sources>`) og som ren
  https-adresse. Feedets felter, der nævner det (`products[].source.name`, rate-kildeetiketter, `meta.note`, verifikationsnoter),
  gengives aldrig ordret uden for Kilder. `scripts/audit-source-name.mjs` (postbuild + `npm run audit`) fejler bygget;
  `BASE=https://stroemforbrug.dk node scripts/audit-source-name.mjs` tjekker produktion.
- Beregneren: kWh/år = kwhPerUse × forbrug × `perYear` — aldrig »× 52« for alt (live indtil 22. nov. 2026: elbil 41.652 kr./år).
  Energimærke-tabel kun når `hasEuLabel`. »kr. kr.« fejler bygget (audit-prices).
- Titler ≤ 60 tegn uden sitenavn og uden pris; beskrivelser 120–158. Danske køn: `articleFor()`/`possessiveFor()` (fem intetkønsord har `article: "et"`).
- Datoer: aldrig `new Date()` som dato; `pageMeta()` flyttes kun ved indholdsændring.
- Eksterne links `target="_blank" rel="noopener noreferrer nofollow"`; affiliate kun via `/go/[slug]`.
- Env-værdier sættes med `printf '%s'`, aldrig `echo`. `git fetch` før build.

## Company

Elpriser.dk ApS (aldrig "Mondo Media ApS" i brugerfladen), CVR 43489984, Hestehave 15, 6400 Sønderborg, mail@elpriser.dk.
