import { createBasket, parseRequestedLines, restoreBasket } from "../implementation/web/index.ts";

// The reserve page keeps Example Studio's basket in the browser's storage across visits; the server reads what the page posts.
export function reservePage(storage: Map<string, string>) {
  const basket = restoreBasket(storage.get("example-studio-basket") ?? null);
  basket.subscribe(() => storage.set("example-studio-basket", basket.serialise()));
  basket.add({ itemSlug: "relaxing-massage", itemName: "Relaxing Massage", categorySlug: "massage", minutes: 60, price: 7000 });
  basket.add({ itemSlug: "deep-facial", itemName: "Deep Facial", categorySlug: "facial-care", minutes: 60, price: 9500 });
  // React reads it with useSyncExternalStore(basket.subscribe, basket.snapshot).
  const { totals } = basket.snapshot();
  const posted = JSON.parse(JSON.stringify({ lines: basket.lines() }));
  return { totals, server: parseRequestedLines(posted.lines), again: createBasket({ lines: [...restoreBasket(storage.get("example-studio-basket") ?? null).lines()] }).totals() };
}
