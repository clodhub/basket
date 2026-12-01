import { createBasket, parseRequestedLines, restoreBasket } from "../implementation/web/index.ts";

// The reserve page keeps Example Shop's basket in the browser's storage across visits; the server reads what the page posts.
export function reservePage(storage: Map<string, string>) {
  const basket = restoreBasket(storage.get("example-shop-basket") ?? null);
  basket.subscribe(() => storage.set("example-shop-basket", basket.serialise()));
  basket.add({ itemSlug: "example-service-1", itemName: "Example service 1", categorySlug: "example-category-1", minutes: 60, price: 7000 });
  basket.add({ itemSlug: "example-service-2", itemName: "Example service 2", categorySlug: "example-category-2", minutes: 60, price: 9500 });
  // React reads it with useSyncExternalStore(basket.subscribe, basket.snapshot).
  const { totals } = basket.snapshot();
  const posted = JSON.parse(JSON.stringify({ lines: basket.lines() }));
  return { totals, server: parseRequestedLines(posted.lines), again: createBasket({ lines: [...restoreBasket(storage.get("example-shop-basket") ?? null).lines()] }).totals() };
}
