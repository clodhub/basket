# Source mapping

Reference revision: `219d7dc979278f850fe0efd83c5e11eee26c3217` of `george-mcintyre/totalsculpt` (the totalsculpt.com web monorepo). Paths below are relative to that repository's root.

- `implementation/web/basket.ts` <-
  - `createBasket`, the basket's `lines`, `add`, `remove`, `clear` and `totals`: `web/apps/beauty-center/src/lib/basket-context.tsx:12-92` (`BasketProvider`, `useBasket`: items with an id, `addItem`, `removeItem`, `clear`, `totalDuration` with 5 minutes between items, `totalPrice`, `itemCount`). Generalised: the React context is a store without a framework, with `subscribe` and a frozen `snapshot` that stays the same object until a change, which React reads with `useSyncExternalStore`; the fields are `itemSlug`, `itemName` and `minutes` for `treatmentSlug`, `treatmentName` and `duration`; prices are minor units; lines are checked; the gap and a line limit are settings; ids are injectable (`newId`).
  - `randomId`: `basket-context.tsx:41-44` (`crypto.randomUUID`). Generalised: where `crypto.randomUUID` is missing, a version 4 UUID from `crypto.getRandomValues`.
  - `serialise`, `restoreBasket`: new; the page saves the basket and restores it after a reload.
  - `totalMinutes`: `web/apps/beauty-center/src/lib/home-visits.ts:13,47-55` (`INTER_TREATMENT_GAP_MINUTES`, `calculateBasketDuration`) and `basket-context.tsx:57-63`. Generalised: the gap is an argument.
  - `totalPrice`: `basket-context.tsx:65-68`.
  - `parseRequestedLines`: `web/apps/beauty-center/src/app/api/reserve/route.ts:55-109` (an array of items, none empty, each with a slug and a numeric duration, `categorySlug` defaulting to empty). Generalised: a line limit; lengths are positive whole minutes and slugs are slugs. Kept: names and prices in the request are not read.
  - `settingsFrom`, `installedSettings`, `DEFAULT_SETTINGS`: new.
- How the page used the basket: `web/apps/beauty-center/src/app/[locale]/reserve/page.tsx:74-84,102,383-389,521-527,625-628`; this stays in the application.
- `implementation/web/settings.ts`: new; the settings template clod renders at install.
- `implementation/web/index.ts`, `implementation/server/index.ts`: new; the entry modules (the server's is the web one).
- `tests/web.test.ts`: new; the source's totals and the reserve route's reading of lines (named in the test names) against the component.
- `examples/consumer.ts`: new, with Example Studio's items.
