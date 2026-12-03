/**
 * audit-prices — ingen pris må stå skrevet; hver pris i den byggede HTML skal være byggets egen.
 *
 * Pass 1 (kilden, src/**): ingen "x,xx kr./kWh", ingen af de gamle konstanter (1,86 / 1,95 / 1,76 /
 *   1,87 / 2,02), ingen momsfaktor uden for feed-kopierne, intet kr.-beløb i samme tabelrække eller
 *   sætning som et kWh-tal i indholdsfilerne (det skal være et {{kr}}-token), ingen ukendte tokens,
 *   intet "kr" i et OG-kort, ingen `new Date()` som dato i sitemap/dateModified.
 * Pass 2 (den byggede HTML, .next/server/app): ingen "{{" (urenderet token); én data-price-basis pr.
 *   prisside; hvert "x,xx kr./kWh" på siden — også når React har sat en <!-- -->-separator mellem tal og
 *   enhed — er et af grundlagets tal (±0,005), et af sidens timetal (data-hourly-basis: dagens min/max/
 *   gennemsnit/billigste og dyreste 3-timers vindue fra feedets timepris), SwitchCta'ens all-in ved sidens
 *   husstandsforbrug (data-deal-allin-dk1/dk2), et spænd eller ≥ 3,00
 *   (offentlig ladning); alle sider deler samme dk1/dk2/måned og samme timetal (ellers har bygget krydset
 *   en feedopdatering — byg igen); grundlaget regnes om mod feedet live og skal ramme inden for 0,01, og
 *   timetallene regnes om med sitets egen summariseTimepris mod feedets timepris for samme dag (±0,005).
 *
 * Kører i postbuild og i `npm run audit`. Fejler = ingen deploy.
 */
import "./lib/env.mjs";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ANY_TOKEN_RE, TOKEN_RE } from "../src/lib/tokens.ts";
import { summariseTimepris } from "../src/lib/hourly-summary.ts";

const ROOT = process.cwd();
const SRC = join(ROOT, "src");
const APP = join(ROOT, ".next", "server", "app");
const errors: string[] = [];
const warnings: string[] = [];
const fail = (m: string) => errors.push(m);

function walk(dir: string, exts: string[], acc: string[] = []): string[] {
  if (!existsSync(dir)) return acc;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, exts, acc);
    else if (exts.some((e) => name.endsWith(e))) acc.push(p);
  }
  return acc;
}
const rel = (p: string) => relative(ROOT, p);

/* ------------------------------------------------------------------ */
/* Pass 1 — kilden                                                     */
/* ------------------------------------------------------------------ */

/** Fjerner ${…}-udtryk og kommentarer, så en beregnet værdi ikke ligner et typet tal. */
function outsideExpressions(text: string): string {
  return text
    .replace(/\$\{[^}]*\}/g, "${}")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

const KWH_PRICE = /\b[12],\d{2}\s*kr\.?\s*(?:\/|pr\.?\s*)k[Ww]h/g;
const OLD_NUMBERS = /\b(?:1,86|1,95|1,76|1,87|2,02)\b/g;
const VAT = /\b1[.,]25\b/g;
const KWH_FIGURE = /\d[\d.]*\s*k[Ww]h/;
const KR_FIGURE = /\d[\d.]*(?:,\d+)?\s*kr\b/;
const CROSS_FUEL = /gasfyr|oliefyr|fjernvarme|naturgas|benzin|diesel|offentlig ladning|lynlader|hurtiglader|\bgas\b|\(gas\)|ækvivalent|besparelse vs|vs\. gas/i;
const PURCHASE = /indkøbspris|købspris|anskaffelse|installation|investering|monteret|håndværker|tilskud|abonnement|startgebyr|wallbox|hjemmelader|pris, inkl\. mont/i;
const HARDWARE_FLOOR = 20000;
const hasHardwareAmount = (text: string) => [...text.matchAll(/(\d{1,3}(?:\.\d{3})+|\d{5,})\s*kr/g)].some((m) => Number(m[1].replace(/\./g, "")) >= HARDWARE_FLOOR);
const EXEMPT_SRC = [/src\/lib\/feed\//, /src\/lib\/format\.ts$/, /src\/lib\/tokens\.ts$/, /src\/lib\/prices-updated\.ts$/];
const CONTENT_FILES = /src\/lib\/appliances(-[a-z0-9]+)?\.ts$/;

for (const file of walk(SRC, [".ts", ".tsx"])) {
  const r = rel(file);
  if (EXEMPT_SRC.some((re) => re.test(r))) continue;
  const raw = readFileSync(file, "utf8");
  const text = outsideExpressions(raw);
  const isOg = /opengraph-image\.tsx$|\/og\//.test(r);

  for (const line of text.split("\n")) {
    if (CROSS_FUEL.test(line) || /pr\. kWh varme/.test(line)) continue;
    for (const m of line.matchAll(KWH_PRICE)) fail(`${r}: skrevet kWh-pris "${m[0]}" — brug {{pris_kwh}} eller formatPrice(t.dk)`);
  }
  for (const m of text.matchAll(OLD_NUMBERS)) fail(`${r}: den gamle konstant ${m[0]} står stadig i kilden`);
  if (!/src\/lib\/feed\//.test(r)) for (const m of text.matchAll(VAT)) warnings.push(`${r}: momsfaktoren ${m[0]} uden for feed-kopierne`);
  if (isOg && /\bkr\b/.test(text)) fail(`${r}: et delekort må ikke bære en pris (kr)`);
  for (const t of raw.matchAll(ANY_TOKEN_RE)) {
    const valid = new RegExp(TOKEN_RE.source).test(t[0]);
    if (!valid) fail(`${r}: ukendt token ${t[0]}`);
  }

  if (CONTENT_FILES.test(r) || /src\/app\//.test(r)) {
    // Tabelrækker: et kr.-beløb i samme <tr> som et kWh-tal skal være et token.
    for (const row of raw.matchAll(/<tr>[\s\S]*?<\/tr>/g)) {
      const cells = row[0];
      if (!KWH_FIGURE.test(cells) || CROSS_FUEL.test(cells) || PURCHASE.test(cells) || hasHardwareAmount(cells)) continue;
      // Tabelhovedet bestemmer rækkens mening: "Besparelse vs. gas" eller "Pris inkl. inst." gælder hver række.
      const before = raw.slice(Math.max(0, row.index! - 1500), row.index!);
      const theadStart = before.lastIndexOf("<thead>");
      const thead = theadStart >= 0 ? before.slice(theadStart) : "";
      if (CROSS_FUEL.test(thead) || PURCHASE.test(thead) || /inkl\. inst|købspris|anskaff/i.test(thead)) continue;
      // Et kr.-beløb FØR det første kWh-tal er en produktpris efterfulgt af en besparelse, ikke en elpris.
      const firstKwh = cells.search(KWH_FIGURE);
      const firstKr = cells.search(KR_FIGURE);
      if (firstKr >= 0 && firstKr < firstKwh) continue;
      const plain = cells.replace(/\{\{[^}]*\}\}/g, "").replace(/\{[^}]*\}/g, "");
      if (KR_FIGURE.test(plain)) fail(`${r}: kr.-beløb ved siden af kWh i en tabelrække skal være et {{kr …}}-token: ${cells.replace(/\s+/g, " ").slice(0, 110)}…`);
    }
    // Sætninger i indholdsfilerne: samme regel pr. sætning.
    if (CONTENT_FILES.test(r)) {
      const prose = raw.replace(/<tr>[\s\S]*?<\/tr>/g, " ").replace(/<[^>]+>/g, " ");
      for (const sentence of prose.split(/(?<=[.!?])\s+|"|\n\s*\{ question/)) {
        if (!KWH_FIGURE.test(sentence) || CROSS_FUEL.test(sentence) || PURCHASE.test(sentence) || hasHardwareAmount(sentence)) continue;
        const plain = sentence.replace(/\{\{[^}]*\}\}/g, "");
        if (KR_FIGURE.test(plain)) fail(`${r}: kr.-beløb i samme sætning som et kWh-tal skal være et token: "${sentence.trim().slice(0, 120)}"`);
      }
    }
  }
}

const sitemap = readFileSync(join(SRC, "app", "sitemap.ts"), "utf8");
if (/lastModified:\s*now\b|const now = new Date\(\)/.test(sitemap)) fail("sitemap.ts genererer datoer med new Date()");
for (const file of walk(join(SRC, "app"), [".tsx"])) {
  if (/dateModified:\s*new Date\(/.test(readFileSync(file, "utf8"))) fail(`${rel(file)}: dateModified: new Date(`);
}

/* ------------------------------------------------------------------ */
/* Pass 2 — den byggede HTML                                           */
/* ------------------------------------------------------------------ */

const attr = (html: string, name: string) => html.match(new RegExp(`${name}="([^"]*)"`))?.[1] ?? null;
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol + 1e-9;
const parseDa = (s: string) => Number(s.replace(/\./g, "").replace(",", "."));

if (!existsSync(APP)) {
  warnings.push("ingen .next/server/app — pass 2 sprunget over (kør efter next build)");
} else {
  const pages = walk(APP, [".html"]).filter((p) => !/_not-found|_global-error|not-found\.html$/.test(p));
  const basisSeen = new Map<string, string[]>();
  /** Timetallene pr. bygget side: nøgle = alle data-hourly-* (sorteret), værdi = siderne. */
  const hourlySeen = new Map<string, string[]>();
  for (const file of pages) {
    // React sætter <!-- --> mellem et {udtryk} og nabo-teksten ("1,52<!-- --> kr./kWh"); uden at fjerne dem
    // så auditten kun priser skrevet i én skabelonstreng.
    const html = readFileSync(file, "utf8").replace(/<!-- -->/g, "");
    const name = rel(file).replace(/^\.next\/server\/app\//, "");
    if (html.includes("{{")) fail(`${name}: urenderet token "{{" i HTML`);
    // Dobbelt enhed (»549 kr. kr.«) — live på hver apparatside indtil 22. nov. 2026; renderWith/collapseUnits retter den.
    const doubled = html.replace(/<script[\s\S]*?<\/script>/g, "").match(/\bkr\.(?:\s|&nbsp;)+kr\./g);
    if (doubled) fail(`${name}: ${doubled.length}× dobbelt enhed »kr. kr.«`);
    // »kr..« — et beløb sidst i en sætning; også i FAQ-schemaet, som Google viser (51 sider indtil 22. nov. 2026).
    const dots = html.match(/\bkr\.\.(?=[\s"\\<]|$)/g);
    if (dots) fail(`${name}: ${dots.length}× »kr..« (brug collapseAbbreviationPeriods)`);
    const basis = html.match(/<p[^>]*data-price-basis[^>]*>/g) ?? [];
    const hasKwhPrice = /\d,\d{2}\s*kr\.\/kWh/.test(html);
    if (basis.length > 1) fail(`${name}: ${basis.length} grundlagssætninger — der må kun være én`);
    if (hasKwhPrice && basis.length === 0) fail(`${name}: siden viser en kWh-pris, men har ingen data-price-basis`);
    if (!basis.length) continue;
    const b = basis[0];
    const declared = ["data-dk1", "data-dk2", "data-dk", "data-cheapest-dk1", "data-cheapest-dk2", "data-cheapest-allin-dk1", "data-cheapest-allin-dk2", "data-diff", "data-typical-dk1", "data-typical-dk2"]
      .map((k) => attr(b, k)).filter((v): v is string => !!v).map(Number);
    const key = `${attr(b, "data-dk1")}|${attr(b, "data-dk2")}|${attr(b, "data-month")}|${attr(b, "data-day") ?? ""}`;
    basisSeen.set(key, [...(basisSeen.get(key) ?? []), name]);
    // Timetallene: hver blok, der skriver dagens timepriser, bærer dem som data-hourly-* (hourlyBasisAttrs).
    const hourlyKeys = new Set<string>();
    for (const el of html.match(/<[a-z]+\b[^>]*\bdata-hourly-basis\b[^>]*>/g) ?? []) {
      const vals = [...el.matchAll(/data-hourly-([a-z0-9-]+?)="([^"]*)"/g)].map((m) => [m[1], m[2]] as const);
      const k = vals.map(([n, v]) => `${n}=${v}`).sort().join("|");
      hourlyKeys.add(k);
      for (const [n, v] of vals) if (n !== "day" && n !== "basis") declared.push(Number(v));
    }
    // SwitchCta ved en anden husstandsstørrelse end 4.000 kWh: aftalens all-in ved netop det forbrug (getDealMarket).
    for (const el of html.match(/<[a-z]+\b[^>]*\bdata-switch-cta\b[^>]*>/g) ?? []) {
      for (const m of el.matchAll(/data-deal-allin-dk[12]="([^"]+)"/g)) declared.push(Number(m[1]));
    }
    if (hourlyKeys.size > 1) fail(`${name}: blokkene på siden har forskellige timetal — byg igen`);
    for (const k of hourlyKeys) hourlySeen.set(k, [...(hourlySeen.get(k) ?? []), name]);
    const body = html.replace(/<script[\s\S]*?<\/script>/g, "");
    for (const m of body.matchAll(/(\d{1,3}(?:\.\d{3})*,\d{2})\s*kr\.\/kWh/g)) {
      const v = parseDa(m[1]);
      const before = body.slice(Math.max(0, m.index! - 12), m.index!);
      if (/\d[,.]\d{1,2}\s*(?:og|til|-|–|—)\s*$/.test(before)) continue; // et spænd
      if (v >= 3) continue; // offentlig ladning m.m.
      if (!declared.some((d) => near(d, v, 0.005))) fail(`${name}: "${m[0]}" er ikke et af byggets grundlagstal (${declared.join(", ")})`);
    }
  }
  if (hourlySeen.size > 1) fail(`bygget krydsede en opdatering af timepriserne — forskellige timetal: ${[...hourlySeen.entries()].map(([k, v]) => `${k} (${v.length} sider, fx ${v[0]})`).join("; ")} — byg igen`);
  if (basisSeen.size > 1) fail(`bygget krydsede en feedopdatering — forskellige grundlag: ${[...basisSeen.entries()].map(([k, v]) => `${k} (${v.length} sider, fx ${v[0]})`).join("; ")} — byg igen`);

  // Grundlaget mod feedet lige nu (fanger en ødelagt motor, ikke feedets egen drift). Med data-day (fra 3. dec. 2026) er
  // grundlaget dagens pris: døgnets gennemsnit af timeprisen + medianen af de rene, varige spotaftalers tillæg, inkl. moms.
  if (basisSeen.size === 1 && process.env.EL_FEED_URL) {
    const [key] = [...basisSeen.keys()];
    const [dk1s, dk2s, , day] = key.split("|");
    const [dk1, dk2] = [Number(dk1s), Number(dk2s)];
    try {
      const { marginalFromFeed, cleanLastingSpotMarkupsOreExVat, median, VAT_FACTOR } = await import("../src/lib/feed/marginal.ts");
      const base = process.env.EL_FEED_URL.trim().replace(/\/$/, "");
      for (const [region, built] of [["DK1", dk1], ["DK2", dk2]] as const) {
        const [m, est, tp] = await Promise.all([
          fetch(`${base}/api/v1/market?region=${region}`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.json()),
          fetch(`${base}/api/v1/estimate?region=${region}&kwh=4000&period=12&compact=1`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.json()),
          day ? fetch(`${base}/api/v1/timepris?region=${region}`, { signal: AbortSignal.timeout(20_000) }).then((r) => r.json()) : null,
        ]);
        let live: number;
        if (day) {
          const today = summariseTimepris(region, tp);
          if (today.day !== day) {
            warnings.push(`${region}: grundlaget er bygget for ${day}, feedets timepris er på ${today.day} — ikke efterregnet (byg igen for dagens pris)`);
            continue;
          }
          live = Math.round((today.avg + (median(cleanLastingSpotMarkupsOreExVat(est.items)) * VAT_FACTOR) / 100) * 100) / 100;
        } else live = marginalFromFeed(region, m.thisMonth, est.items).krPerKwh;
        if (!near(live, built, 0.01)) warnings.push(`${region}: bygget med ${built.toFixed(2)} kr./kWh, feedet siger ${live.toFixed(2)} nu — bygget er ældre end feedet (ok) eller motoren regner forkert (ikke ok)`);
      }
    } catch (e) {
      warnings.push(`kunne ikke efterregne grundlaget mod feedet: ${(e as Error).message}`);
    }
  }

  // Timetallene mod feedets timepris, regnet med sitets egen summariseTimepris. Samme dag = skal ramme
  // (±0,005): ellers står der et timetal på siden, som feedet ikke giver. Ny dag siden bygget = advarsel.
  if (hourlySeen.size === 1 && process.env.EL_FEED_URL) {
    const [key] = [...hourlySeen.keys()];
    const built = Object.fromEntries(key.split("|").map((kv) => kv.split("=") as [string, string]));
    try {
      const base = process.env.EL_FEED_URL.trim().replace(/\/$/, "");
      for (const region of ["DK1", "DK2"] as const) {
        const res = await fetch(`${base}/api/v1/timepris?region=${region}`, { signal: AbortSignal.timeout(20_000) });
        if (!res.ok) throw new Error(`timepris ${region}: HTTP ${res.status}`);
        const live = summariseTimepris(region, await res.json());
        if (live.day !== built.day) {
          warnings.push(`timetallene er bygget for ${built.day}, feedet er på ${live.day} — ikke efterregnet (byg igen for dagens tal)`);
          break;
        }
        const r = region.toLowerCase();
        const checks: [string, number | undefined][] = [
          [`min-${r}`, live.min], [`max-${r}`, live.max], [`avg-${r}`, live.avg],
          [`cheapest-${r}`, live.cheapest.krPerKwh], [`dearest-${r}`, live.dearest.krPerKwh],
          [`tomorrow-cheapest-${r}`, built[`tomorrow-cheapest-${r}`] !== undefined ? live.tomorrowCheapest?.krPerKwh : undefined],
        ];
        for (const [n, v] of checks) {
          if (built[n] === undefined || v === undefined) continue;
          if (!near(Number(built[n]), v, 0.005)) fail(`timetal ${n}: bygget ${built[n]}, feedets timepris for ${live.day} giver ${v.toFixed(2)} — byg igen (eller motoren regner forkert)`);
        }
      }
    } catch (e) {
      warnings.push(`kunne ikke efterregne timetallene mod feedet: ${(e as Error).message}`);
    }
  }
}

/* ------------------------------------------------------------------ */

for (const w of warnings) console.warn(`  advarsel: ${w}`);
if (errors.length) {
  console.error(`\naudit-prices: ${errors.length} fejl`);
  for (const e of errors.slice(0, 60)) console.error(`  ✗ ${e}`);
  if (errors.length > 60) console.error(`  … og ${errors.length - 60} til`);
  process.exit(1);
}
console.log(`audit-prices: ok (${warnings.length} advarsler)`);
