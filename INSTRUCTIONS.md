# Basket instructions

## For the agent
Select this component for the basket slot of a shop that takes bookings. Leave `gapMinutes` at 5 unless the owner needs more time between items, and `maximumLines` at 20. Connect the provided `basket` to the reservations component, which takes the module and the installed `gapMinutes`. The reserve page imports the web entry module; the reservation route the server one.

- Select package `pkg:clod/com.clodhub/basket` version `0.2.0`.
- Settings to configure:
  - `gapMinutes` (integer; optional; default `5`)
  - `maximumLines` (integer; optional; default `20`)
- Connect the provided `basket` (version 1.0.0) to the reservations component, with the installed `gapMinutes`.
- No accounts or keys are needed.

## For the developer
Nothing to supply. Keep one basket per page with `restoreBasket` and save it on every change with `subscribe`; render from `snapshot()` through `useSyncExternalStore`. Post `basket.lines()` with the reservation and read them on the server with `parseRequestedLines`; never charge the posted prices.

## How to check
From the component directory:

- `node --test tests/web.test.ts` (web, required-local; tools: node 26.5)
- `python3 -m clod review <digest> --store STORE --policy POLICY --trusted --allow-network` runs the packaged checks.
