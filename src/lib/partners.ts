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
};

export const PARTNER_GO_SLUGS = new Set(Object.keys(PARTNERS));

/** /go/-slug for et feed-selskab, eller null når vi ikke har en aftale. */
export function goSlugFor(feedSupplierSlug: string): string | null {
  for (const [go, feed] of Object.entries(PARTNERS)) if (feed === feedSupplierSlug) return go;
  return null;
}
