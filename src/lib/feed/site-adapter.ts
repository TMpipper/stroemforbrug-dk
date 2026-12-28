/**
 * Kontrakten mellem feedets fælles komponenter og det enkelte site.
 *
 * De fælles komponenter (examples/site/components/comparison/ og /featured/) kopieres ordret
 * ind i hvert site og må ikke rettes dér. Alt, der er sitets eget — ruter, sporingslink,
 * anmeldelsessider — når komponenterne gennem ÉN fil på sitet: `src/lib/site-adapter.ts`,
 * som eksporterer `SITE` og opfylder denne grænseflade (`satisfies SiteAdapter`).
 *
 * DENNE FIL ER EN KOPI (src/lib/feed/site-adapter.ts på sitet). Ret den i el-feed.
 */
export interface SiteAdapter {
  /** Sitets nøgle i feedets `sites`-tabel og hos go-redirectoren: "elselskab", "billigste" … */
  key: string;
  routes: {
    /** Metodesiden: "/beregningsmetode/" eller "/vores-metode/". */
    method: string;
    /** Afsnittet om anmærkninger (OBS/Frarådes) på metodesiden, med anker. */
    advisories: string;
    /** Afsnittet om udvælgelsen af de fremhævede (§ 6 a), med anker. */
    featured: string;
    /** Privatlivspolitikkens afsnit om e-mail-formularen. */
    privacyLead: string;
    /** Hvor et selskab kan gøre indsigelse mod en anmærkning. */
    complaint: string;
  };
  /** Link til partnerens anmeldelse på dette site — eller null, når sitet ingen har. */
  reviewHref(partnerSlug: string): string | null;
  /**
   * Sitets standard for sammenligningen, når siden og adressen ikke siger andet: periode og
   * forvalgte filtre. Udeladt = 12 måneder og alle pristyper. En side kan stadig give
   * `period`/`initialFilters` til InteractiveFeed/ComparisonShell, og adressen vinder altid.
   * Typerne er skrevet ud her, så kontrakten ikke importerer noget (se CompareFilters).
   */
  defaults?: {
    period?: 6 | 12;
    /**
     * Rækker pr. visning i listen (udeladt = PAGE_SIZE, 20). Knappen henter én portion mere ad gangen.
     * Elselskab.dk: 10 (23. nov. 2026) — hver række er tekst, der står ordret på søstrene, og
     * novemberopdateringen behandlede siderne som kopier af hinanden.
     */
    pageSize?: number;
    /**
     * Rækkerne i blokken "Selskaber vi fraråder" tegnes først, når læseren åbner den (udeladt =
     * false: de står i HTML'en, sammenfoldet). Begrundelserne står ens på alle søstre.
     */
    advisedLazy?: boolean;
    /**
     * Linjen »N aftaler med introtilbud eller velkomstrabat er skjult — vis dem« i værktøjslinjen, når
     * sidens standard skjuler en tilbudstype (`filters.offerTypes` uden begge typer) og filtret faktisk
     * skjuler noget (udeladt = false: ingen linje, HTML'en er som før). Til et site, der åbner listen
     * uden tilbud: læseren skal kunne se, at billigere rabataftaler er taget ud, og slå dem til.
     */
    hiddenOffersNotice?: boolean;
    /**
     * Listen åbner med »Kun elselskabets egen pris (tillæg, abonnement og gebyrer)« slået til (udeladt =
     * false: hele regningen, som før). Første gengivelse — den byggede HTML — bruger standarden, så der er
     * intet glimt af hele regningen. Adressen vinder: `kun-selskab=0` slår den fra, `kun-selskab=1` til, og
     * kun et valg, der ikke er standarden, skrives i adressen. En side kan give `initialSupplierOnly` til
     * InteractiveFeed/ComparisonShell. Elselskab.dk: true (ejeren, 1. dec. 2026).
     */
    supplierOnly?: boolean;
    filters?: {
      priceTypes?: ("fast" | "variabel")[];
      settlementTypes?: ("faktisk" | "aconto")[];
      offerTypes?: ("introtilbud" | "velkomstrabat")[];
      hideRestricted?: boolean;
    };
  };
  /** Sitets egne ord i sammenligningen — se WidgetCopy. Udeladt = feedets ordlyd. */
  copy?: Partial<WidgetCopy>;
  /**
   * Naturgas — kun sites med gassammenligningen (components/gas-comparison/). Udeladt = ingen
   * knapper. `goHref` får feedets `trackingSlug` (feedets slug + "-gas") og svarer med sitets
   * /go/-link, når sitet har en aftale med selskabet — ellers null. Et selskab, vi fraråder,
   * får aldrig en knap, uanset hvad den svarer. Hold funktionen let: adapteren ender også i
   * klientkomponenter (links til selskabssider gives som prop til InteractiveGasFeed).
   */
  gas?: {
    goHref(trackingSlug: string): string | null;
    /** Metodens afsnit om naturgas, med anker. Udeladt = `routes.method`. */
    method?: string;
  };
  /**
   * Ladebokse — kun sites med ladeboks-sammenligningen (components/ladeboks-comparison/).
   * `goHref` får sælgerens `trackingSlug` ("<sælger>-ladeboks") og rækkens tilbud
   * (`LadeboksGoOffer`) og svarer med sitets /go/-link, når sitet har en aftale — ellers null,
   * og rækken står uden knap. Knappen flytter aldrig rækkefølgen: den er regnet af totalprisen
   * alene.
   *
   * Har sitet ét link til køb og et andet til leje (OK siden 2. nov. 2026: `ok-ladeboks` og
   * `ok-ladeboks-leje`), vælger det efter `offer.rented`. Et site med ét link pr. sælger kan
   * ignorere andet argument. `offer` er udeladt, når kalderen ikke viser ét bestemt tilbud
   * (fx en knap pr. sælger) — så gælder køb-linket.
   */
  ladeboks?: {
    goHref(trackingSlug: string, offer?: LadeboksGoOffer): string | null;
    /** Metodens afsnit om ladebokse, med anker. Udeladt = `routes.method`. */
    method?: string;
    /** Elpriser.dk-appens side (smart opladning). Udeladt = ingen app-linje under listen. */
    appHref?: string;
  };
}

/**
 * Rækkens tilbud, som `ladeboks.goHref` får det. Skrevet ud her, så kontrakten ikke importerer
 * noget; de fælles komponenter laver det med `goOfferOf()` i ladeboks-compare.ts.
 */
/**
 * Ordene i den fælles sammenligning, som et site kan skrive selv (23. nov. 2026). Funktionen er
 * den samme på alle søstre — tal, etiketter, knapper og regler — men forklaringerne og rækkernes
 * sætninger stod ordret ens på Elselskab.dk, Elpriser.dk og Billigste-elselskab.nu, og efter
 * novemberopdateringen viste Google kun én af dem pr. søgning. Udeladt nøgle = feedets ordlyd
 * (components/comparison/copy.ts). Tal og datoer kommer færdigformaterede; skriv aldrig et tal ind.
 */
export interface WidgetCopy {
  /** Afsnittet under listens overskrift. */
  headingIntro: string;
  /** "Sådan er tallene regnet": overskrift, afsnit (det sidste slutter med linket) og linkets tekst. */
  methodTitle: string;
  methodParagraphs: (v: { areaLabel: string; spotMonth: string | null }) => string[];
  methodLink: string;
  /** Under "Få link på e-mail" på et selskab uden aftale. */
  leadNote: string;
  /**
   * Rækkens ord om tilbud og gebyrer. Siden 30. nov. 2026 er rækken slank: på selve rækken står kun `rebate`,
   * `afterIntroShort` og `introUnknownSuccessor` (én linje hver — at prisen bygger på et tilbud, må aldrig gemmes bag et
   * klik). `paymentFee` og `afterIntro` står under »Vis detaljer«. `supplierPart` og `withoutRebate` vises ikke længere
   * (detaljernes tabel bærer elselskabets del og prisen år to); nøglerne er blevet, så et site med egne ord stadig typer.
   */
  supplierPart: string;
  paymentFee: (v: { fee: string; method: string }) => string;
  rebate: (v: { kr: string }) => string;
  withoutRebate: (v: { kr: string }) => string;
  afterIntro: (v: { until: string; next: string; prices: { energy: string; kind: "tillæg" | "elpris"; subscription: string; annual: string } | null }) => string;
  /** Rækkens ene linje om et introtilbud: hvornår det slutter, og hvad aftalen koster bagefter. */
  afterIntroShort: (v: { until: string; prices: { energy: string; kind: "tillæg" | "elpris"; subscription: string } | null }) => string;
  introUnknownSuccessor: string;
  /**
   * Under »Afregning« i »Vis detaljer« på en forudbetalt aftale (3. dec. 2026): selskabets sammenlignelige aftale med
   * betaling for faktisk forbrug (`actualUseAlternative` i el-feed-compare). `amount` er forskellen i hele regningen over
   * perioden, færdigformateret uden fortegn; `direction` siger, om alternativet koster mere ("more"), mindre ("less") eller
   * det samme ("same" — så er `amount` null). `period` er »om året« eller »over 6 måneder«. Kun i panelet, aldrig på rækken.
   */
  actualUse: (v: { supplier: string; product: string; amount: string | null; direction: "more" | "less" | "same"; period: string }) => string;
  /** Foran begrundelsen på en række, der er billigere end den med "Billigst lige nu". */
  whyNotLead: string;
  /** Samme indledning, når den billigste række bærer elbilmærket (`label` = »Billigst fra 6.000 kWh«) i stedet. */
  whyNotLeadEv: (p: { label: string }) => string;
  /** Forklaringen øverst i blokken med frarådede selskaber (før linket). */
  advisedIntro: string;
  /** Filterpanelet (selve knapperne og etiketterne er fælles, `data-shared-label`): noten under periodevalget og den sidste sætning nederst. */
  periodNote: string;
  filterAdvisoryNote: string;
  /**
   * Værktøjslinjens linje om tilbud, sidens standard skjuler (kun med `defaults.hiddenOffersNotice`):
   * sætningen før tankestregen og knappens tekst. `count` er færdigformateret; `one` er true ved præcis én aftale.
   */
  offersHidden: (v: { count: string; one: boolean }) => string;
  offersHiddenShow: string;
  /**
   * De fremhævede kort (components/featured/): sætningen efter "Annonce: …" (selve mærket er
   * lovpligtigt og fælles). `featuredBelowLead` står foran `featuredSorted`, når sammenligningen
   * står længere nede; uden for sammenligningen er linket fælles, og kun `featuredSorted` er sitets.
   */
  featuredBelowLead: string;
  featuredSorted: string;
  /** "Største velkomstrabat lige nu": underrubrikken og slutsætningen ved en kontant rabat. */
  /** `supplier` er selskabet med den største rabat — ved lighed alle navnene (»OK og AURA«), så sætningen skal kunne bære flere. */
  topPickLede: (v: { partners: string; supplier: string }) => string;
  rebateClosing: string;
}

export interface LadeboksGoOffer {
  /** Feedets tilbuds-id ("ok-ladepakke-leje"). Kun til logning — vælg aldrig link efter id'et. */
  id: string;
  type: "eje" | "leje" | "udskift" | "abonnement";
  /**
   * true = lejet boks: `leje`, eller `udskift` uden engangskøb af boksen men med fast månedlig
   * leje (`isRentedOffer`). false = købt boks eller ladeabonnement uden boks.
   */
  rented: boolean;
}
