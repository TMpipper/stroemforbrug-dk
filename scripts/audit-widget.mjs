#!/usr/bin/env node
/**
 * audit-widget — Elpriser.dk's kort og tidspunkt-blokken sidder, hvor de skal, i den byggede HTML.
 *
 *  1. Hver apparatside har præcis én tidspunkt-blok (data-best-time) med et beregnet kr.-tal og en
 *     henvisning til Elpriser.dk (data-family-link).
 *  2. Forsiden, /elpriser/ og /varmepumpe/ har Elpriser.dk's iframe (apparatsiderne ikke længere, 22. nov. 2026) —
 *     præcis så mange som ventet, med title og loading="lazy" — og ingen anden side har en iframe.
 *  3. Ingen side linker til en anden af vores domæner end elpriser.dk (audit-claims vogter listen;
 *     her kontrolleres, at familielinket findes i header og footer på hver side).
 *  4. next.config.ts sender frame-src for elpriser.dk.
 *  5. Elpriser.dk-appens promo (ejerens app-undtagelse 19. okt. 2026, el-feed components/app-promo) står, hvor
 *     den skal: én stribe på hver apparatside og på /varmepumpe/, /beregner/, /elpriser/ og elbil-guiden; et bånd
 *     på de tunge apparater; ingen promo over beregnerens elaftale (data-calculator-deal), intet bånd/kort over
 *     skifte-CTA'en (data-switch-cta) og ingen promo under eller inde i PartnerCta (data-partner-cta). Fra 3. dec. 2026
 *     (ejeren: appen på alle sider, gerne med popup) har alle sider uden for NO_APP en promo, og hver side med en promo —
 *     undtagen /app/ — præcis én laptop-popup, én bundbjælke og Safaris smart-banner. (audit-app-promo vogter resten:
 *     antal, links, cifre.)
 *
 * Kører efter `next build` (postbuild / npm run audit).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { walkHtml } from "./lib/html.mjs";

const ROOT = process.cwd();
const BUILD = join(ROOT, ".next/server/app");
const errors = [];
const fail = (m) => errors.push(m);

const files = walkHtml(BUILD).filter((f) => !/_not-found|_global-error/.test(f));
if (!files.length) { console.log("audit-widget: ingen bygget HTML — kør efter next build."); process.exit(0); }
const pathOf = (f) => { const p = f.slice(BUILD.length).replace(/\.html$/, ""); return p === "/index" ? "/" : `${p}/`; };

const urls = JSON.parse(readFileSync(join(ROOT, "content/urls.json"), "utf8")).map((u) => u.path);
const RESERVED = new Set(["/", ...JSON.parse(readFileSync(join(ROOT, "content/routes.json"), "utf8")).reserved.map((r) => `/${r}/`)]);
const appliancePaths = new Set(urls.filter((p) => !RESERVED.has(p) && !p.startsWith("/husstand/") && !p.startsWith("/varmepumpe/") && !p.startsWith("/apparater/") && /^\/[a-z0-9-]+\/$/.test(p)));

const IFRAME = /<iframe\b[^>]*src="https:\/\/elpriser\.dk\/embed\/elpriser\/[^"]+"[^>]*>/g;
let appliances = 0, iframes = 0, strips = 0, bands = 0;
// 3. nov. 2026 (ejeren): også forsiden, guiderne, husstandssiderne, varmepumpetyperne og /apparater/ — og hver stribe har laptop-popup'en.
const STRIP_PAGES = new Set(["/", "/varmepumpe/", "/varmepumpe/luft-til-vand/", "/varmepumpe/luft-til-luft/", "/beregner/", "/elpriser/", "/hvad-koster-det-at-lade-en-elbil/",
  "/husstand/", "/husstand/1-person/", "/husstand/2-personer/", "/husstand/familie/", "/husstand/med-varmepumpe/", "/stromslugere/", "/gennemsnitligt/",
  "/standby/", "/sparetips/", "/spare-paa-stroemmen/", "/hvad-koster-en-kwh/", "/apparater/"]);
// Sider uden appens promo: de juridiske (app-promo.config.json noPromo) og søgesiden.
const NO_APP = new Set([...JSON.parse(readFileSync(join(ROOT, "scripts/app-promo.config.json"), "utf8")).noPromo.map((p) => `${p}/`), "/soeg/"]);
let overlayPages = 0;
const lastIndex = (text, re) => { let i = -1; for (const m of text.matchAll(re)) i = m.index; return i; };
for (const f of files) {
  const html = readFileSync(f, "utf8");
  const path = pathOf(f);
  const frames = [...html.matchAll(IFRAME)];
  // 22. nov. 2026 (ejeren: ~4 promoer pr. apparatside): kortet kun på forsiden, /elpriser/ og /varmepumpe/ — på apparatsiderne viser tidspunkt-blokken de samme timer.
  const expected = path === "/" ? 1 : path === "/elpriser/" ? 1 : path === "/varmepumpe/" ? 1 : 0;
  if (frames.length !== expected) fail(`${path}: ${frames.length} iframe(s) fra elpriser.dk, ventede ${expected}`);
  for (const m of frames) {
    if (!/title="[^"]+"/.test(m[0])) fail(`${path}: iframen mangler title`);
    if (!/loading="lazy"/.test(m[0])) fail(`${path}: iframen er ikke loading="lazy"`);
  }
  iframes += frames.length;
  if (appliancePaths.has(path)) {
    appliances++;
    const blocks = html.match(/data-best-time="(window|always-on|use-time)"/g) ?? [];
    if (blocks.length !== 1) fail(`${path}: ${blocks.length} tidspunkt-blok(ke), ventede 1`);
    // React skiller tekstknuder med <!-- -->; fjern dem, før tal og enhed læses som én streng.
    const block = (html.match(/<section[^>]*data-best-time[\s\S]*?<\/section>/)?.[0] ?? "").replace(/<!--\s*-->/g, "");
    if (!/\d,\d{2} kr\.\/kWh/.test(block)) fail(`${path}: tidspunkt-blokken har intet beregnet kr./kWh-tal`);
    if (!/kl\. \d{2}–\d{2}/.test(block)) fail(`${path}: tidspunkt-blokken nævner intet tidsrum`);
    if (!/data-family-link/.test(block)) fail(`${path}: tidspunkt-blokken henviser ikke til Elpriser.dk`);
  }
  /* 5. Appens promo. Positioner måles uden <script> (Next's flight-payload gentager hver attribut til sidst). */
  const body = html.replace(/<script\b[\s\S]*?<\/script>/gi, "").replace(/<!--[\s\S]*?-->/g, "");
  const promos = [...body.matchAll(/\sdata-app-promo="(strip|band|card)"/g)].map((m) => ({ v: m[1], i: m.index }));
  const hasStrip = promos.some((p) => p.v === "strip");
  const hasBand = promos.some((p) => p.v === "band");
  strips += hasStrip ? 1 : 0;
  bands += hasBand ? 1 : 0;
  if (STRIP_PAGES.has(path) && !hasStrip) fail(`${path}: appens stribe mangler`);
  // Apparatsiderne: ét bånd før FAQ'en og ingen stribe (ejeren 22. nov. 2026).
  if (appliancePaths.has(path) && !hasBand) fail(`${path}: appens bånd mangler på apparatsiden`);
  if (appliancePaths.has(path) && hasStrip) fail(`${path}: appens stribe står stadig på apparatsiden — kun båndet (22. nov. 2026)`);
  const partnerCta = body.search(/\sdata-partner-cta=/);
  const lastCalcDeal = lastIndex(body, /\sdata-calculator-deal=/g);
  const lastSwitch = lastIndex(body, /\sdata-switch-cta(?=[\s=>])/g);
  for (const p of promos) {
    if (partnerCta >= 0 && p.i > partnerCta) fail(`${path}: appens ${p.v} står under eller inde i PartnerCta — den skal stå før`);
    // Undtagelse (ejeren 3. nov. 2026): apparatsidernes stribe står over beregneren; bånd/kort og andre siders striber stadig under elaftalen.
    if (lastCalcDeal >= 0 && p.i < lastCalcDeal) fail(`${path}: appens ${p.v} står over beregnerens elaftale`);
    if (p.v !== "strip" && lastSwitch >= 0 && p.i < lastSwitch) fail(`${path}: appens ${p.v} står over skifte-CTA'en`);
  }
  // 3. dec. 2026 (ejeren: »push the elpriser.dk app … on all the pages maybe with popup«, OK står, hvor det står).
  const hasPromo = promos.length > 0;
  if (!hasPromo && !NO_APP.has(path)) fail(`${path}: appens promo mangler — alle sider har den fra 3. dec. 2026`);
  const overlays = hasPromo && path !== "/app/" ? 1 : 0;
  overlayPages += overlays;
  const popups = (body.match(/\sdata-app-promo="popup"/g) ?? []).length;
  if (popups !== overlays) fail(`${path}: ${popups} laptop-popup(s), ventede ${overlays}`);
  const bars = (body.match(/\sdata-app-promo="bar"/g) ?? []).length;
  if (bars !== overlays) fail(`${path}: ${bars} bundbjælke(r), ventede ${overlays}`);
  const banner = /<meta[^>]+name="apple-itunes-app"/.test(html);
  if (hasPromo && !banner) fail(`${path}: Safaris smart-banner mangler ved appens promo`);
  if (!hasPromo && banner) fail(`${path}: Safaris smart-banner uden appens promo`);

  const familyLinks = (html.match(/data-family-link/g) ?? []).length;
  if (familyLinks < 2) fail(`${path}: familielinket til Elpriser.dk mangler i header/footer (${familyLinks})`);
}
if (appliances < 40) fail(`kun ${appliances} apparatsider fundet`);

const cfg = readFileSync(join(ROOT, "next.config.ts"), "utf8");
if (!/frame-src https:\/\/elpriser\.dk/.test(cfg)) fail("next.config.ts: frame-src https://elpriser.dk mangler");
if (!existsSync(join(ROOT, "src/components/widget/ElpriserWidget.tsx"))) fail("src/components/widget/ElpriserWidget.tsx mangler (feed-sync)");

if (errors.length) { console.error(`audit-widget: ${errors.length} fejl`); for (const e of errors.slice(0, 40)) console.error(`  ✗ ${e}`); process.exit(1); }
console.log(`audit-widget: ok — ${appliances} apparatsider med tidspunkt-blok, ${iframes} Elpriser.dk-kort, familielink på alle sider; appens stribe på ${strips} sider, bånd på ${bands}; popup, bundbjælke og smart-banner på ${overlayPages}.`);
