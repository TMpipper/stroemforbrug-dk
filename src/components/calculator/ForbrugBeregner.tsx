"use client";

import { useId, useState } from "react";
import { Zap } from "lucide-react";
import { formatKrExact, formatPrice, priceWhen } from "@/lib/format";
import type { CalculatorOption } from "@/lib/types";
import CompanyLogo from "@/components/ui/CompanyLogo";

/** Priserne kommer fra serveren (getPrices()) — klienten kender ingen konstant. */
export interface CalculatorPrices {
  dk1: number;
  dk2: number;
  /** "2026-10" */
  month: string;
  /** "2026-12-03" = dagens snitpris; null = månedens skøn. */
  day: string | null;
}
/** Den billigste rene, varige aftale pr. landsdel og hvad én kWh er billigere på den. */
export interface CalculatorDealRegion {
  supplierName: string;
  logoUrl: string | null;
  productName: string;
  goSlug: string | null;
  savingPerKwh: number;
  subscriptionKrMonth: number;
  /** Fastpris: `markupOre` er hele energiprisen, ikke et tillæg. */
  spotBased: boolean;
  markupOre: number;
  feesKrYear: number;
  bindingMonths: number;
  scope: string;
}
export interface CalculatorDeal {
  DK1: CalculatorDealRegion | null;
  DK2: CalculatorDealRegion | null;
}

interface ForbrugBeregnerProps {
  title: string;
  options: CalculatorOption[];
  prices: CalculatorPrices;
  deal: CalculatorDeal;
  usageLabel?: string;
  usageUnit?: string;
  usageMin?: number;
  usageMax?: number;
  usageDefault?: number;
  usageStep?: number;
  /** kWh/år = kwhPerUse × forbrug × perYear (52 for »pr. uge«, 365 for »pr. dag«). Påkrævet — før regnede alle 52. */
  perYear: number;
  /** Enheden for én `kwhPerUse` i ental efter »pr.«: "gang", "time", "døgn", "km" … */
  per?: string;
  defaultIndex?: number;
}

/** kWh med dansk komma og nok decimaler til, at et lille tal ikke bliver 0,0. */
function kwhText(n: number): string {
  const digits = n >= 10 ? 0 : n >= 1 ? 1 : n >= 0.1 ? 2 : 3;
  return n.toLocaleString("da-DK", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export default function ForbrugBeregner({
  title,
  options,
  prices,
  deal,
  usageLabel = "Antal gange pr. uge",
  usageUnit = "pr. uge",
  usageMin = 1,
  usageMax = 14,
  usageDefault = 3,
  usageStep = 1,
  perYear,
  per = "gang",
  defaultIndex = 0,
}: ForbrugBeregnerProps) {
  // useId keeps the label/input pair unique when several calculators share a page
  const sliderId = useId();
  const [selectedIndex, setSelectedIndex] = useState(defaultIndex);
  const [usage, setUsage] = useState(usageDefault);
  const [region, setRegion] = useState<"DK1" | "DK2">("DK1");
  const price = region === "DK1" ? prices.dk1 : prices.dk2;
  const best = deal[region];

  const selected = options[selectedIndex];
  const kwhPerYear = selected.kwhPerUse * usage * perYear;
  const kwhPerMonth = kwhPerYear / 12;

  const costPerYear = kwhPerYear * price;
  const costPerMonth = kwhPerMonth * price;
  // The saving comes from the household's aftale, not from this appliance alone,
  // so it scales with the per-kWh differential (marginal mod marginal) — never (elpris − all-in).
  const savings = best ? Math.max(0, kwhPerYear * best.savingPerKwh) : 0;

  const fmt = (n: number) =>
    n < 10
      ? n.toFixed(2).replace(".", ",")
      : Math.round(n).toLocaleString("da-DK");

  return (
    <div className="my-10 rounded-card overflow-hidden bg-surface shadow-card" data-calculator>
      {/* Header */}
      <div className="bg-ink px-6 py-5 text-center">
        <div className="flex items-center justify-center gap-2 mb-1">
          <Zap className="w-5 h-5 text-white/80" />
          <h2 className="font-heading text-xl sm:text-2xl font-semibold text-white">
            {title}
          </h2>
        </div>
        <p className="text-white/70 text-sm">
          Beregn dit strømforbrug og se hvad det koster
        </p>
      </div>

      <div className="bg-surface px-6 py-6 space-y-6">
        {/* Appliance selector */}
        <div>
          <p className="font-heading font-medium text-sm text-ink-900 mb-3">
            Vælg type:
          </p>
          <div className="space-y-2">
            {options.map((opt, i) => (
              <button
                key={opt.label}
                onClick={() => setSelectedIndex(i)}
                className={`w-full text-left px-4 py-3 rounded-card border-2 transition-colors text-sm ${
                  i === selectedIndex
                    ? "border-accent bg-accent-soft text-ink font-medium"
                    : "border-border bg-surface text-ink-body hover:border-brand-500"
                }`}
              >
                {opt.label} ({kwhText(opt.kwhPerUse)} kWh pr. {per})
              </button>
            ))}
          </div>
        </div>

        {/* Region */}
        <div>
          <p className="font-heading font-medium text-sm text-ink-900 mb-3">Landsdel:</p>
          <div className="grid grid-cols-2 gap-2" role="group" aria-label="Landsdel">
            {(["DK1", "DK2"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={region === r}
                onClick={() => setRegion(r)}
                className={`px-4 py-3 rounded-card border-2 transition-colors text-sm ${
                  region === r ? "border-accent bg-accent-soft text-ink font-medium" : "border-border bg-surface text-ink-body hover:border-brand-500"
                }`}
              >
                {r === "DK1" ? "Vest for Storebælt" : "Øst for Storebælt"}
                <span className="block text-xs text-ink-500">{formatPrice(r === "DK1" ? prices.dk1 : prices.dk2)} kr./kWh{prices.day ? " i dag" : ""}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Usage slider */}
        <div>
          <div className="flex justify-between items-center mb-2">
            <label htmlFor={sliderId} className="font-heading font-medium text-sm text-ink-900">
              {usageLabel}:
            </label>
            <span className="text-lg font-bold text-ink tabular">
              {usage.toLocaleString("da-DK")} {usageUnit}
            </span>
          </div>
          <input
            id={sliderId}
            type="range"
            aria-valuetext={`${usage.toLocaleString("da-DK")} ${usageUnit}`}
            min={usageMin}
            max={usageMax}
            step={usageStep}
            value={usage}
            onChange={(e) => setUsage(Number(e.target.value))}
            className="w-full h-2 bg-border rounded-full appearance-none cursor-pointer accent-accent"
          />
          <div className="flex justify-between text-xs text-ink-600 mt-1">
            <span>
              {usageMin.toLocaleString("da-DK")} {usageUnit}
            </span>
            <span>
              {usageMax.toLocaleString("da-DK")} {usageUnit}
            </span>
          </div>
        </div>

        {/* Results */}
        <div>
          <p className="font-heading font-medium text-sm text-ink-900 mb-3">
            Beregnet strømforbrug:
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-surface-alt rounded-card px-4 py-3 text-center">
              <p className="text-xs text-ink-500">Pr. {per}</p>
              <p className="text-lg font-bold text-ink-900">
                {fmt(selected.kwhPerUse * price)} kr.
              </p>
              <p className="text-xs text-ink-400">
                {kwhText(selected.kwhPerUse)} kWh
              </p>
            </div>
            <div className="bg-surface-alt rounded-card px-4 py-3 text-center">
              <p className="text-xs text-ink-500">Pr. måned</p>
              <p className="text-lg font-bold text-ink-900">
                {fmt(costPerMonth)} kr.
              </p>
              <p className="text-xs text-ink-400">{fmt(kwhPerMonth)} kWh</p>
            </div>
            <div className="bg-accent-soft rounded-card px-4 py-3 text-center">
              <p className="text-xs text-success-ink font-medium">Pr. år</p>
              <p className="text-2xl font-bold text-ink tabular">
                {fmt(costPerYear)} kr.
              </p>
              <p className="text-xs text-ink-400">{fmt(kwhPerYear)} kWh</p>
            </div>
            <div className="bg-surface-alt rounded-card px-4 py-3 text-center">
              <p className="text-xs text-ink-500">Over 10 år</p>
              <p className="text-lg font-bold text-ink-900">
                {fmt(costPerYear * 10)} kr.
              </p>
              <p className="text-xs text-ink-400">{fmt(kwhPerYear * 10)} kWh</p>
            </div>
          </div>
        </div>

        {/* Savings highlight */}
        {best && (
          <div className="bg-bg-blue rounded-card px-4 py-4" data-calculator-deal={best.goSlug ?? "none"}>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <CompanyLogo name={best.supplierName} logoUrl={best.logoUrl} size="md" />
                <div className="text-sm text-ink-body">
                  <p>
                    {savings > 10 ? (
                      <>
                        <strong className="text-ink">Spar {fmt(savings)} kr./år</strong> på dette apparat ved at skifte til {best.supplierName} —{" "}
                      </>
                    ) : (
                      <>Billigste elaftale {best.scope}: <strong className="text-ink">{best.supplierName}</strong> — </>
                    )}
                    elselskabet får kun <strong className="text-ink">{formatKrExact(best.subscriptionKrMonth)} kr. om måneden</strong>
                    {!best.spotBased
                      ? ` og en fast elpris på ${best.markupOre} øre pr. kWh`
                      : best.markupOre === 0 ? " og 0 øre i spottillæg" : ` og ${best.markupOre} øre pr. kWh i tillæg`}
                    {best.feesKrYear === 0 ? ", ingen gebyrer" : ""}
                    {best.bindingMonths === 0 ? " og ingen binding" : ""}. Skiftet gælder hele husstandens forbrug, så den samlede besparelse er typisk en del større.
                  </p>
                </div>
              </div>
              {best.goSlug ? (
                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <a href={`/go/${best.goSlug}`} target="_blank" rel="noopener noreferrer nofollow" className="shrink-0 btn-cta whitespace-nowrap">
                    Se {best.supplierName}
                  </a>
                  <span className="text-[11px] text-ink-muted">Annoncelink</span>
                </div>
              ) : null}
            </div>
          </div>
        )}

        <p className="text-xs text-ink-400 text-center">
          Beregnet med marginalprisen {formatPrice(price)} kr./kWh inkl. moms, afgifter og
          transport i {region === "DK1" ? "Vestdanmark" : "Østdanmark"} ({priceWhen(prices)}).
          Abonnement er ikke medregnet, da det er en fast udgift uanset forbrug. Faktisk pris
          afhænger af dit elselskab, dit netområde og spotprisen time for time.
        </p>
      </div>
    </div>
  );
}
