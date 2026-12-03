import AppPromo from "@/components/app-promo/AppPromo";
import AppSmartBanner from "@/components/app-promo/AppSmartBanner";
import type { AppPromoContext } from "@/lib/feed/app-promo";
import AppPopup from "./AppPopup";

/**
 * Appens bånd med kittets bundbjælke, Safaris smart-banner og laptop-popup'en — sider uden stribe (apparat- og modelsiderne)
 * får de samme flader som stribesiderne, uden at noget på siden flytter sig (ejeren 3. dec. 2026: »push the elpriser.dk app …
 * on all the pages maybe with popup«; OK skal blive stående, hvor det står).
 */
export default function AppBand({ placement, context }: { placement: string; context: AppPromoContext }) {
  return (
    <>
      <AppSmartBanner />
      <AppPromo variant="band" placement={placement} context={context} bar />
      <AppPopup context={context} />
    </>
  );
}
