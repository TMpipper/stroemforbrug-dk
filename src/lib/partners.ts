/**
 * De selskaber, sitet har en aftale med — og derfor kan sende til via /go/.
 *
 * Nøglen er /go/-sluggen (go.tjekelregning.dk/c/stroemforbrug/<slug>), værdien feedets
 * selskabs-slug. Kun en aftale fra et selskab her får en knap; alle andre vises uden link.
 * Listen er IKKE et grundlag for "billigst" — det er feedets hele marked (se prices.ts).
 */
export const PARTNERS: Record<string, string> = {
  "altid-energi": "altid-energi",
  // SEF Energi: aftalen ophørte 30. november 2026 (selskabet forlod Trackwise) — vises som alle andre uden aftale.
  ewii: "ewii",
  aura: "aura",
  ok: "ok",
  "dcc-energi": "dcc-energi",
  norlys: "norlys",
  goenergi: "goenergi", // aftale 12. oktober 2026 (Trackwise offer 33)
  ebbefos: "ebbefos-energihandel", // aftale 30. oktober 2026 (ACE Conversions offer 41)
  enkel: "enkel-energi", // direkte aftale 11. december 2026 (prøveperiode på tre måneder); lander på kvartalsaftalen
  karnfull: "karnfull-energi", // aftale 15. december 2026 (ACE Conversions offer 34)
};

/**
 * Aftalelinks: feedets produktslug → selskabets feed-slug, for aftaler med deres egen /go/-række hos redirectoren, så
 * knappen ved netop den aftale lander på selskabets bestilling af den (Enkel Energi 11. dec., Ebbefos 15. dec. 2026). /go/-slugget ER
 * produktslugget; hvor det lander, står kun hos redirectoren. Selskabet skal også stå i PARTNERS.
 */
export const PRODUCT_LINKS: Record<string, string> = {
  "enkel-kvartal": "enkel-energi",
  "enkel-stroem": "enkel-energi",
  "enkel-stroem-plus": "enkel-energi",
  "enkel-natur": "enkel-energi",
  "enkel-natur-plus": "enkel-energi",
  // Ebbefos: én /go/-række pr. aftale fra 15. dec. 2026 (ACE Conversions offer 41, url_id 29/28/30).
  "ebbefos-energihandel-bare-stroem": "ebbefos-energihandel",
  "ebbefos-energihandel-lavt-forbrug": "ebbefos-energihandel",
  "ebbefos-energihandel-stroem": "ebbefos-energihandel",
};

export const PARTNER_GO_SLUGS = new Set([...Object.keys(PARTNERS), ...Object.keys(PRODUCT_LINKS)]);

/** /go/-slug for et feed-selskab (og evt. dets aftale, når aftalen har sit eget link), eller null når vi ikke har en aftale. */
export function goSlugFor(feedSupplierSlug: string, productSlug?: string | null): string | null {
  for (const [go, feed] of Object.entries(PARTNERS)) {
    if (feed !== feedSupplierSlug) continue;
    return productSlug && PRODUCT_LINKS[productSlug] === feedSupplierSlug ? productSlug : go;
  }
  return null;
}
