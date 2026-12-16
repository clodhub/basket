# Appointment selection

This selection holds duration-priced services and gaps between them. It is not a product-quantity cart, an order or a capacity allocation.

## Purpose and facilities
A customer books one or more items in one visit: a 60-minute service and a 45-minute one. The reserve page keeps them in a basket: `createBasket` (or `restoreBasket` from the text the page saved in localStorage) gives lines with ids, `add` and `remove`, totals whose length counts a gap between items (`gapMinutes`, 5 in the source), a limit on the number of lines, `subscribe` and a `snapshot` that stays the same object until a change, which is what React's `useSyncExternalStore` needs. On the server `parseRequestedLines` reads what the page posts, keeping only item slugs and lengths: prices always come from the catalogue.

Facilities: `basket` (Keep a basket of booking lines in the page with totals and change notification, save and restore it, and read posted lines on the server).

## User inputs
`gapMinutes` is the time between two items of one visit, counted in the total length the calendar must have free (default 5). `maximumLines` is the most lines a basket and a request may have (default 20).

- `gapMinutes` (integer; optional; default `5`)
- `maximumLines` (integer; optional; default `20`)

## Artefacts and dependencies
`component.json` maps every `implementation/` source into `components/basket/`:

- `implementation/server/index.ts` -> `components/basket/server/index.ts`
- `implementation/web/basket.ts` -> `components/basket/web/basket.ts`
- `implementation/web/index.ts` -> `components/basket/web/index.ts`
- `implementation/web/settings.ts` -> `components/basket/web/settings.ts`

Dependencies: none.
`tools.lock.json` pins verification tools: node 26.5. Licence: `Apache-2.0` (`LICENCE`, `NOTICE`).

## Provided interfaces
- `interfaces/basket.json` defines `basket` version 1.0.0: `createBasket` (and the basket's `lines`, `add`, `remove`, `clear`, `totals`, `subscribe`, `snapshot`, `serialise`), `restoreBasket`, `totalMinutes`, `totalPrice`, `parseRequestedLines`, `settingsFrom`, `installedSettings` and `DEFAULT_SETTINGS`, exported by both `web/index.ts` and `server/index.ts`.

## Required interfaces
None.

## Integration
In the reserve page (a client component), from `components/<slot>/web/index.ts`: `const basket = restoreBasket(localStorage.getItem(key))`, `basket.subscribe(() => localStorage.setItem(key, basket.serialise()))`, and `useSyncExternalStore(basket.subscribe, basket.snapshot, () => emptySnapshot)` with `emptySnapshot = restoreBasket(null).snapshot()` for the server render. The page posts `basket.lines()`; the reservation route, from `components/<slot>/server/index.ts`, reads them with `parseRequestedLines` (the request's `items`) and the reservations component takes the module with the installed `gapMinutes` to total the length with `totalMinutes`.

## Visual definition and connected examples
`visual/definition.json` maps its ports to the provided and required interfaces. `visual/examples/connected.json` connects the component to an illustrative application consumer. Both image formats and a text description are retained under `visual/output/`.

## Infrastructure
No service or account: pure functions and a small store in the application's own code, in the browser and on the server. The page keeps the saved text in the browser's localStorage.

## Verification
`tests/web.test.ts` checks the settings template, that the server entry module is the web one, the source's totals and gap, adding, removing and clearing with injected and random ids, refusals and the line limit, subscription and the stable frozen snapshot, saving and restoring with invalid text and lines, starting lines, the reserve route's reading of posted lines with the source's loopholes closed, and the example. The class suite (`classes/basket-class/check.mjs`) checks the same contract in both entry modules.

- `node --test tests/web.test.ts` (web, required-local; tools: node 26.5)

## Scenarios and presentation
A visitor to Example Shop adds Example service 1 for 60 minutes (€75) and Example service 2 for 60 minutes (€80): the page shows 2 items, 125 minutes, €155, and still shows them after a reload. The reserve route reads the two slugs and lengths, prices them from the catalogue and asks the calendar for 125 free minutes.

## Updates and removal
Patch updates replace the files only; the component keeps no data on the server. The page's saved text carries `format: 1`; a version that changes it reads other text as an empty basket.
