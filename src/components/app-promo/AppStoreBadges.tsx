// Fælles komponent fra el-feed (examples/site/components/app-promo/) — ret den dér, ikke her.
import { ANDROID_LIVE, ASSET_BASE, IOS_LIVE, playStoreUrl, storeUrl } from "@/lib/feed/app-promo";
import { APP_PROMO_SITE } from "@/lib/app-promo-site";

/**
 * Apples og Googles officielle badges (må ikke tegnes om). Kun når butikssiden findes: Google
 * Play-badget står, når ANDROID_LIVE er sand (fra 24. okt. 2026), med sitets `web-<site>` i Googles
 * install referrer. Højst ét App Store-badge pr. side (audit-app-promo) — derfor har striben og kortet intet.
 *
 * `loading="lazy"`: badgerne står mest i sidefoden, og de 23 KB blev hentet før alt andet på hver side
 * (3. dec. 2026). Står de øverst (appsiden), henter browseren dem straks alligevel.
 */
export default function AppStoreBadges({ placement, className = "" }: { placement: string; className?: string }) {
  if (!IOS_LIVE && !ANDROID_LIVE) return null;
  return (
    <div className={`flex flex-wrap items-center gap-3 ${className}`}>
      {IOS_LIVE && (
        <a
          href={storeUrl(APP_PROMO_SITE.key)}
          target="_blank"
          rel="noopener"
          data-store="ios"
          data-app-cta={`${placement}:store`}
          aria-label="Hent Elpriser.dk-appen i App Store"
          className="inline-flex rounded-[8px] transition-opacity hover:opacity-85 motion-reduce:transition-none"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- officielt SVG-badge, skal ikke optimeres */}
          <img src={`${ASSET_BASE}/badges/app-store-da.svg`} alt="Hent i App Store" width={150} height={50} loading="lazy" decoding="async" className="h-[50px] w-auto" />
        </a>
      )}
      {ANDROID_LIVE && (
        <a
          href={playStoreUrl(APP_PROMO_SITE.key)}
          target="_blank"
          rel="noopener"
          data-store="android"
          data-app-cta={`${placement}:play`}
          aria-label="Hent Elpriser.dk-appen i Google Play"
          className="inline-flex transition-opacity hover:opacity-85 motion-reduce:transition-none"
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- officielt badge */}
          <img src={`${ASSET_BASE}/badges/google-play-da.png`} alt="Nu på Google Play" width={168} height={65} loading="lazy" decoding="async" className="h-[65px] w-auto" />
        </a>
      )}
    </div>
  );
}
