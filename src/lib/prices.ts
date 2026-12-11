/**
 * Sitets prismotor — det ENE sted, der afgør marginal mod all-in. Alt andet får tallene som argument.
 *
 * To priser, som aldrig må blandes:
 *  - `marginal` (kr./kWh inkl. moms, UDEN abonnement): hvad én kWh mere koster. Det er prisen,
 *    et apparat koster at bruge. Fælles regel fra el-feed (src/lib/feed/marginal.ts).
 *  - `deals[*].cheapest/typical` (hele regningen ved REFERENCE_KWH, MED abonnementer): hvad en
 *    husstand betaler — kun til "skift elselskab", aldrig til et apparat.
 *
 * Den eneste lovlige krydsning er `savingPerKwh`: forskellen mellem markedets marginalpris og
 * den billigste rene, varige aftales marginalpris. Den skalerer ærligt ned til ét apparat.
 *
 * Fra 3. dec. 2026 (ejeren: »Why is it not the correct hour prices on all the pages?«) er `marginal` DAGENS pris:
 * døgnets gennemsnit af timepriserne (samme tal som tidspunkt-blokken) plus månedens median-tillæg. Månedens
 * skøn (`monthMarginal`) bruges stadig til aftalerne og besparelsen, så ingen besparelse regnes på én dags pris.
 *
 * Feedet er sandheden. Fejler det, kaster vi: under ISR beholder Next den sidst byggede side,
 * og i prebuild stopper audit-feed bygget, før det kan skrive forkerte tal. Ingen reservekonstant.
 */
import { cache } from "react";
import { elFeed, type Place } from "./feed/client";
import { VAT_FACTOR, basisSentence, formatMarginal, marginalFromFeed, type MarginalPrice } from "./feed/marginal";
import { cheapestBadgeId, fromFeed, isClean, isLastingDeal, marketReference, scopeText, sortProducts } from "./feed/compare";
import type { FeedEstimateProduct, FeedEstimateResponse } from "./feed/types";
import { goSlugFor } from "./partners";
import { getToday, type TodayPrices } from "./hourly-today";
import { danishDate } from "./format";

export type Region = "DK1" | "DK2";
export const REGIONS: readonly Region[] = ["DK1", "DK2"];
/** Feedets standardforbrug — et forbrugstal, ikke en pris. */
export const REFERENCE_KWH = 4000;
export const PERIOD_MONTHS = 12 as const;

/** Mærkede tal, så en all-in-pris ikke kan sniges ind, hvor et apparat regnes. */
export type MarginalKr = number & { readonly __kind?: "marginal" };
export type AllInKr = number & { readonly __kind?: "all-in" };

export interface Marginal {
  dk1: MarginalPrice;
  dk2: MarginalPrice;
  /** Landsgennemsnit (lige vægt DK1/DK2), rundet til øre — til prosa med ét tal. */
  dk: MarginalKr;
  /** "2026-10" */
  month: string;
  /** "2026-12-03", når prisen er døgnets gennemsnit af timepriserne; null = månedens skøn (feedet havde ikke dagens timer). */
  day: string | null;
  /** Den obligatoriske grundlagssætning. */
  basis: string;
}

export interface CheapestDeal {
  id: string;
  supplierSlug: string;
  supplierName: string;
  /** Feedets spejlede logo (/api/v1/logo/<slug>.<ext>?v=…) — aldrig en lokal fil. */
  logoUrl: string | null;
  productName: string;
  /** /go/-slug når selskabet er partner, ellers null (ingen knap). */
  goSlug: string | null;
  spotBased: boolean;
  /** Hele regningen over 12 måneder ved `kwh`, inkl. abonnementer. */
  allInKr: AllInKr;
  allInKrPerKwh: AllInKr;
  /** Aftalens energipris/tillæg, øre/kWh inkl. moms. */
  energyOreInclVat: number;
  /** Elselskabets abonnement ved dette forbrug, kr./md. inkl. moms (Altids trin ved 4.000 kWh = 18). */
  subscriptionKrMonth: number;
  /** Alle gebyrer pr. år inkl. moms: kWh-gebyrer, månedlige gebyrer og betalingsgebyr. */
  feesKrYear: number;
  /** Elselskabets samlede andel af regningen pr. år (abonnement + tillæg × kWh + gebyrer), kr. inkl. moms. */
  supplierKrYear: number;
  bindingMonths: number;
  /** Aftalens marginalpris: markedets grundlag + aftalens tillæg (spot) eller net+afgifter + fast energipris. */
  marginalKrPerKwh: MarginalKr;
  validTo: string | null;
}

/** Den billigste rene, varige aftale blandt de selskaber, vi har en aftale med — det, den store knap peger på. */
export interface CheapestPartner extends CheapestDeal {
  goSlug: string;
  /** Placering blandt alle rene, varige aftaler i markedet (1 = markedets billigste). */
  rankInMarket: number;
  /** Samme årspris som markedets billigste aftale (fx Altid Energi = Enkel Energi 2026-10-11). */
  tiedWithCheapest: boolean;
  /** "af de N elselskaber uden anmærkning, vi har en aftale med, ved 4.000 kWh om året i …" */
  partnerScope: string;
}

export interface DealMarket {
  region: Region;
  cheapestPartner: CheapestPartner | null;
  kwh: number;
  areaLabel: string;
  regionRepresentative: boolean;
  periodMonths: typeof PERIOD_MONTHS;
  cheapest: CheapestDeal | null;
  /** Medianen af de rene, varige aftaler — "en typisk aftale", ikke den billigste. */
  typical: { allInKr: AllInKr; allInKrPerKwh: AllInKr; offers: number; suppliers: number } | null;
  /** Omfanget, enhver superlativ skal stå sammen med i samme sætning. */
  scope: string;
  offers: number;
  suppliers: number;
  generatedAt: string;
}

export interface SitePrices {
  /** Det, et apparat koster at bruge: dagens pris, eller månedens skøn uden dagens timer. */
  marginal: Marginal;
  /** Månedens skøn (feedets fælles regel) — kun til aftalerne og besparelsen. */
  monthMarginal: Marginal;
  deals: Record<Region, DealMarket>;
  /** Feedets eget tidsstempel for aftalerne (ISO). */
  generatedAt: string;
}

const roundOre = (kr: number) => Math.round(kr * 100) / 100;

/**
 * Feedets logo-URL → vores egen /api/logo/… (samme fil, samme hash). Browseren henter så billedet fra
 * samme oprindelse; Chromium (ORB) blokerede det ellers direkte fra el-feed. Kilden er stadig kun feedet.
 */
export function localLogoUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = url.match(/\/api\/v1\/logo\/([a-z0-9-]+\.[a-z]+)(?:\?v=([a-f0-9]+))?/i);
  if (!m) return null;
  return `/api/logo/${m[1]}${m[2] ? `?v=${m[2]}` : ""}`;
}

function dealMarketFrom(region: Region, kwh: number, res: FeedEstimateResponse, marginal: MarginalPrice): DealMarket {
  const items = res.items;
  if (!items.length) throw new Error(`el-feed: ingen aftaler for ${region} ved ${kwh} kWh`);
  const rows = items.map(fromFeed);
  const clean = rows.filter((r) => isClean(r) && isLastingDeal(r));
  const areaLabel = res.meta.area.gridCompany ?? res.meta.area.gridArea;
  const scope = scopeText(clean.length, new Set(clean.map((r) => r.supplierSlug)).size, areaLabel, kwh, res.meta.periodMonths);
  const ref = marketReference(rows);
  const bestId = cheapestBadgeId(rows);
  const best = bestId ? items.find((p) => p.slug === bestId) ?? null : null;
  // Partnerne: rene, varige aftaler fra selskaber med /go/-aftale, billigste først — i listens egen rækkefølge, så to
  // aftaler til præcis samme pris afgøres som badget »Billigst lige nu« (Trustpilot, så navn), aldrig af feedets orden.
  const partnerRows = sortProducts(clean.filter((r) => goSlugFor(r.supplierSlug)), "billigst");
  const partnerBest = partnerRows[0] ? items.find((p) => p.slug === partnerRows[0].id) ?? null : null;
  const cheapestPartner: CheapestPartner | null = partnerBest
    ? {
        ...cheapestFrom(partnerBest, kwh, marginal),
        goSlug: goSlugFor(partnerBest.supplier.slug, partnerBest.slug)!,
        rankInMarket: clean.findIndex((r) => r.id === partnerBest.slug) + 1,
        tiedWithCheapest: !!best && Math.round(best.estimate.totalInclVat) === Math.round(partnerBest.estimate.totalInclVat),
        partnerScope: `af de ${new Set(partnerRows.map((r) => r.supplierSlug)).size} elselskaber uden anmærkning, vi har en aftale med, ved ${kwh.toLocaleString("da-DK")} kWh om året i ${areaLabel}`,
      }
    : null;
  return {
    region,
    cheapestPartner,
    kwh,
    areaLabel,
    regionRepresentative: res.meta.area.regionRepresentative,
    periodMonths: PERIOD_MONTHS,
    cheapest: best ? cheapestFrom(best, kwh, marginal) : null,
    typical: ref ? { allInKr: ref.allInKr, allInKrPerKwh: roundOre(ref.allInKr / kwh), offers: ref.offers, suppliers: ref.suppliers } : null,
    scope,
    offers: clean.length,
    suppliers: new Set(clean.map((r) => r.supplierSlug)).size,
    generatedAt: res.meta.generatedAt,
  };
}

function cheapestFrom(p: FeedEstimateProduct, kwh: number, m: MarginalPrice): CheapestDeal {
  const spotBased = p.prices.spotBased;
  const energyOreInclVat = p.prices.energyOreInclVat;
  // Spotaftale: markedets grundlag (spot + net + afgifter) + tillægget.
  // Fastprisaftale: net + afgifter (uden spot) + den faste energipris.
  const netAndChargesKr = ((m.parts.gridOre + m.parts.chargesOre) * VAT_FACTOR) / 100;
  const marginalKrPerKwh = spotBased ? m.baseKrPerKwh + energyOreInclVat / 100 : netAndChargesKr + energyOreInclVat / 100;
  return {
    id: p.slug,
    supplierSlug: p.supplier.slug,
    supplierName: p.supplier.name,
    logoUrl: localLogoUrl(p.supplier.logoUrl),
    productName: p.name,
    goSlug: goSlugFor(p.supplier.slug, p.slug),
    spotBased,
    allInKr: p.estimate.totalInclVat,
    allInKrPerKwh: roundOre(p.estimate.totalInclVat / kwh),
    energyOreInclVat,
    subscriptionKrMonth: p.prices.subscriptionKrMonthInclVat,
    feesKrYear: Math.round((p.prices.perKwhFeesOreInclVat * kwh) / 100 + p.prices.monthlyFeesKrMonthInclVat * 12 + p.prices.paymentFeesKrYearInclVat),
    supplierKrYear: Math.round(p.supplierCost.annualInclVat),
    bindingMonths: p.bindingMonths ?? 0,
    marginalKrPerKwh: roundOre(marginalKrPerKwh),
    validTo: p.prices.validTo,
  };
}

const estimateFor = cache(async (region: Region, kwh: number) =>
  elFeed.estimate({ region, kwh, period: PERIOD_MONTHS, compact: 1 } as Place & { kwh: number; period: 12; compact: 1 }),
);
const marketFor = cache(async (region: Region) => elFeed.market({ region }));

/**
 * Kun til ækvivalenskontrollen af kodemod'en (scripts/equivalence-check.mjs): bygger sitet med en
 * fastlåst marginalpris, så den nye HTML kan sammenlignes med den gamle. Virker aldrig på Vercel.
 */
const DEV_OVERRIDE: Partial<Record<Region, number>> | null = (() => {
  if (process.env.VERCEL || !process.env.PRICE_OVERRIDE_DEV) return null;
  const [a, b] = process.env.PRICE_OVERRIDE_DEV.split(",").map(Number);
  return a ? { DK1: a, DK2: b || a } : null;
})();

const marginalFor = cache(async (region: Region): Promise<MarginalPrice> => {
  const [m, est] = await Promise.all([marketFor(region), estimateFor(region, REFERENCE_KWH)]);
  const real = marginalFromFeed(region, m.thisMonth, est.items);
  const o = DEV_OVERRIDE?.[region];
  if (o) return { ...real, krPerKwh: o, baseKrPerKwh: o - 0.1 };
  return real;
});

/**
 * Dagens marginalpris for én landsdel: døgnets gennemsnit af timepriserne (spot + nettarif + Energinet + elafgift,
 * inkl. moms — tidspunkt-blokkens tal) plus månedens median-tillæg. Leddene er døgnets gennemsnit af timernes led.
 */
function todayMarginal(month: MarginalPrice, today: TodayPrices): MarginalPrice {
  return {
    ...month,
    spotBasis: `døgnets gennemsnit af timepriserne ${danishDate(today.day)}`,
    krPerKwh: roundOre(today.avg + (month.parts.markupOre * VAT_FACTOR) / 100),
    baseKrPerKwh: roundOre(today.avg),
    parts: {
      spotOre: today.parts.spotOre / VAT_FACTOR,
      gridOre: today.parts.gridOre / VAT_FACTOR,
      chargesOre: today.parts.chargesOre / VAT_FACTOR,
      markupOre: month.parts.markupOre,
    },
  };
}

function todayBasisSentence(dk1: MarginalPrice, dk2: MarginalPrice, day: string): string {
  return (
    `Regnet med ${formatMarginal(dk1.krPerKwh)} i Vestdanmark (DK1) og ${formatMarginal(dk2.krPerKwh)} i Østdanmark (DK2): ` +
    `døgnets gennemsnit af timepriserne ${danishDate(day)} — spotpris, nettariffen i landsdelens repræsentative netområde, ` +
    `Energinets tariffer og elafgift — plus medianen af de rene, varige spotaftalers tillæg, alt inkl. moms og uden abonnement, ` +
    `som ikke ændrer sig, når et apparat bruger en time mere. Prisen skifter time for time og fra dag til dag.`
  );
}

/** Alle sitets priser for dette build/request — ét kald pr. render, delt af alle komponenter. */
export const getPrices = cache(async (): Promise<SitePrices> => {
  const [dk1, dk2, est1, est2, t1, t2] = await Promise.all([
    marginalFor("DK1"),
    marginalFor("DK2"),
    estimateFor("DK1", REFERENCE_KWH),
    estimateFor("DK2", REFERENCE_KWH),
    getToday("DK1").catch(() => null),
    getToday("DK2").catch(() => null),
  ]);
  if (dk1.month !== dk2.month) throw new Error(`el-feed: DK1 (${dk1.month}) og DK2 (${dk2.month}) er i hver sin måned`);
  const monthMarginal: Marginal = {
    dk1, dk2, dk: roundOre((dk1.krPerKwh + dk2.krPerKwh) / 2), month: dk1.month, day: null, basis: basisSentence(dk1, dk2),
  };
  // Dagens pris, når feedet har dagens timer for begge landsdele — ellers månedens skøn (og under ækvivalenskontrollen).
  let marginal = monthMarginal;
  if (t1 && t2 && t1.day === t2.day && !DEV_OVERRIDE) {
    const [a, b] = [todayMarginal(dk1, t1), todayMarginal(dk2, t2)];
    marginal = { dk1: a, dk2: b, dk: roundOre((a.krPerKwh + b.krPerKwh) / 2), month: t1.day.slice(0, 7), day: t1.day, basis: todayBasisSentence(a, b, t1.day) };
  }
  return {
    marginal,
    monthMarginal,
    deals: { DK1: dealMarketFrom("DK1", REFERENCE_KWH, est1, dk1), DK2: dealMarketFrom("DK2", REFERENCE_KWH, est2, dk2) },
    generatedAt: est1.meta.generatedAt,
  };
});

/** Markedet ved et andet forbrug end referencen — til CTA'en på husstands- og varmepumpesider. */
export const getDealMarket = cache(async (region: Region, kwh: number): Promise<DealMarket> => {
  const [res, m] = await Promise.all([estimateFor(region, kwh), marginalFor(region)]);
  return dealMarketFrom(region, kwh, res, m);
});

/** Feedets ni boligtyper (forbrugsvælgeren) — hentes, skrives aldrig af. */
export const getPresets = cache(async () => (await elFeed.presets()).items);

/** Det, beregneren (klient) må kende: de to marginalpriser, måneden og dagen (null = månedens skøn). */
export function calculatorPrices(p: SitePrices) {
  return { dk1: p.marginal.dk1.krPerKwh, dk2: p.marginal.dk2.krPerKwh, month: p.marginal.month, day: p.marginal.day };
}

/**
 * Beregnerens aftale: den billigste rene, varige aftale blandt PARTNERNE (den har en knap) — markedets
 * billigste som reserve, hvis ingen partner er med. Besparelsen er marginal mod marginal.
 */
export function calculatorDeal(p: SitePrices) {
  const one = (r: Region) => {
    const m = p.deals[r];
    const c = m.cheapestPartner ?? m.cheapest;
    if (!c) return null;
    // Besparelsen regnes på månedens skøn, aldrig på én dags pris (ejeren 3. dec. 2026).
    const marginal = p.monthMarginal[r === "DK1" ? "dk1" : "dk2"].krPerKwh;
    return {
      supplierName: c.supplierName,
      logoUrl: c.logoUrl,
      productName: c.productName,
      goSlug: c.goSlug,
      savingPerKwh: Math.max(0, roundOre(marginal - c.marginalKrPerKwh)),
      subscriptionKrMonth: c.subscriptionKrMonth,
      spotBased: c.spotBased,
      markupOre: Math.round(c.energyOreInclVat),
      feesKrYear: c.feesKrYear,
      bindingMonths: c.bindingMonths,
      /** Omfanget, der skal stå sammen med "billigst" — partnerskopet, når aftalen er en partners. */
      scope: "partnerScope" in c ? (c as CheapestPartner).partnerScope : m.scope,
    };
  };
  return { DK1: one("DK1"), DK2: one("DK2") };
}

/** Den tokenbare del af priserne — det, prosaen må regne med. */
export function tokenPrices(p: SitePrices) {
  return { dk: p.marginal.dk, dk1: p.marginal.dk1.krPerKwh, dk2: p.marginal.dk2.krPerKwh, month: p.marginal.month, day: p.marginal.day };
}

/**
 * Hvad én kWh er billigere på den billigste rene, varige aftale end på markedets marginalpris.
 * Den ENESTE lovlige krydsning af de to prisverdener — og den er marginal mod marginal.
 */
export function savingPerKwh(p: SitePrices, region: Region): number {
  const c = p.deals[region].cheapest;
  if (!c) return 0;
  return Math.max(0, roundOre(p.monthMarginal[region === "DK1" ? "dk1" : "dk2"].krPerKwh - c.marginalKrPerKwh));
}

/** Årlig besparelse, der kan tilskrives ét apparats forbrug, kr. */
export function applianceSaving(kwhPerYear: number, p: SitePrices, region: Region): number {
  return Math.max(0, kwhPerYear * savingPerKwh(p, region));
}
