import assert from "node:assert/strict";
import test from "node:test";
import * as web from "../implementation/web/index.ts";
import { randomId } from "../implementation/web/basket.ts";
import * as server from "../implementation/server/index.ts";
import { importRendered, placeholders } from "./render.ts";
import { reservePage } from "../examples/consumer.ts";

const { DEFAULT_SETTINGS, createBasket, installedSettings, parseRequestedLines, restoreBasket, settingsFrom, totalMinutes, totalPrice } = web;
const template = new URL("../implementation/web/settings.ts", import.meta.url);
const counter = () => {
  let n = 0;
  return () => `line-${++n}`;
};
const serviceOne = { itemSlug: "example-service-1", itemName: "Example service 1", categorySlug: "example-category-1", minutes: 60, price: 7000 };
const serviceTwo = { itemSlug: "example-service-2", itemName: "Example service 2", categorySlug: "example-category-2", minutes: 60, price: 9500 };
const short = { itemSlug: "example-service-1", itemName: "Example service 1", categorySlug: "example-category-1", minutes: 45, price: 6000 };

test("the settings template names the gap and the line limit and renders to the defaults", async () => {
  assert.deepEqual(placeholders(template).sort(), ["gapMinutes", "maximumLines"]);
  const rendered = await importRendered<{ rawSettings: Record<string, string> }>(template, { gapMinutes: 5, maximumLines: 20 });
  assert.deepEqual(rendered.rawSettings, { gapMinutes: "5", maximumLines: "20" });
  assert.deepEqual(settingsFrom(rendered.rawSettings), DEFAULT_SETTINGS);
  assert.deepEqual(DEFAULT_SETTINGS, { gapMinutes: 5, maximumLines: 20 });
  assert.deepEqual(installedSettings(), DEFAULT_SETTINGS);
  assert.deepEqual(settingsFrom({ gapMinutes: "0", maximumLines: 3 }), { gapMinutes: 0, maximumLines: 3 });
  for (const bad of [{ gapMinutes: "-1" }, { gapMinutes: 2.5 }, { gapMinutes: "five" }, { gapMinutes: 241 }, { maximumLines: "0" }, { maximumLines: 101 }]) {
    assert.throws(() => settingsFrom(bad), RangeError, JSON.stringify(bad));
  }
});

test("the server entry module is the web one", () => {
  assert.deepEqual(Object.keys(server).sort(), Object.keys(web).sort());
});

test("totals as the source's basket and calculateBasketDuration", () => {
  assert.equal(totalMinutes([], 5), 0);
  assert.equal(totalMinutes([{ minutes: 60 }], 5), 60);
  assert.equal(totalMinutes([{ minutes: 60 }, { minutes: 45 }, { minutes: 30 }], 5), 145);
  assert.equal(totalMinutes([{ minutes: 60 }, { minutes: 45 }], 0), 105);
  assert.equal(totalPrice([]), 0);
  assert.equal(totalPrice([{ price: 7000 }, { price: 9500 }, { price: 0 }]), 16500);
  assert.throws(() => totalMinutes([{ minutes: 1.5 }], 5), RangeError);
  assert.throws(() => totalMinutes([{ minutes: 60 }], -1), RangeError);
  assert.throws(() => totalPrice([{ price: 75.5 }]), RangeError);
  assert.throws(() => totalPrice([{ price: Number.MAX_SAFE_INTEGER }, { price: 1 }]), RangeError);
});

test("a basket adds, removes and clears lines with ids from newId", () => {
  const basket = createBasket({ newId: counter() });
  assert.deepEqual(basket.add(serviceOne), { ok: true, id: "line-1" });
  assert.deepEqual(basket.add({ ...serviceTwo, extra: "dropped" } as never), { ok: true, id: "line-2" });
  assert.deepEqual(basket.add(short), { ok: true, id: "line-3" });
  assert.deepEqual(basket.lines().map((line) => line.id), ["line-1", "line-2", "line-3"]);
  assert.deepEqual(basket.lines()[1], { id: "line-2", ...serviceTwo });
  assert.deepEqual(basket.totals(), { count: 3, minutes: 175, price: 22500 });
  assert.equal(basket.remove("line-2"), true);
  assert.equal(basket.remove("line-2"), false);
  assert.deepEqual(basket.totals(), { count: 2, minutes: 110, price: 13000 });
  basket.clear();
  assert.deepEqual(basket.totals(), { count: 0, minutes: 0, price: 0 });
  // Without newId the ids are random UUIDs; an id newId repeats is a programmer's error.
  const added = createBasket().add(serviceOne);
  assert.ok(added.ok && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(added.id));
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  Object.defineProperty(crypto, "randomUUID", { value: undefined, configurable: true });
  try {
    const ids = new Set(Array.from({ length: 50 }, randomId));
    assert.equal(ids.size, 50);
    assert.ok([...ids].every((id) => UUID.test(id)));
  } finally {
    delete (crypto as { randomUUID?: unknown }).randomUUID;
  }
  assert.ok(UUID.test(randomId()) && typeof crypto.randomUUID === "function");
  const repeating = createBasket({ newId: () => "same" });
  repeating.add(serviceOne);
  assert.throws(() => repeating.add(serviceTwo), RangeError);
  assert.throws(() => createBasket({ newId: () => "" }).add(serviceOne), RangeError);
});

test("add refuses lines that are not lines, and a full basket", () => {
  const basket = createBasket({ newId: counter(), maximumLines: 2 });
  for (const bad of [null, {}, { ...serviceOne, minutes: 0 }, { ...serviceOne, minutes: 30.5 }, { ...serviceOne, price: -1 }, { ...serviceOne, price: 75.5 },
    { ...serviceOne, itemSlug: "Example service 1" }, { ...serviceOne, itemName: " " }, { ...serviceOne, categorySlug: "Example Category" }, { ...serviceOne, minutes: "60" }]) {
    assert.deepEqual(basket.add(bad as never), { ok: false, code: "INVALID_LINE" }, JSON.stringify(bad));
  }
  assert.equal(basket.add({ ...serviceOne, categorySlug: "" }).ok, true);
  assert.equal(basket.add({ ...serviceOne, price: 0 }).ok, true);
  assert.deepEqual(basket.add(serviceTwo), { ok: false, code: "BASKET_FULL" });
  assert.equal(basket.lines().length, 2);
});

test("subscribe and snapshot are what React's useSyncExternalStore needs", () => {
  const basket = createBasket({ newId: counter() });
  const first = basket.snapshot();
  assert.equal(basket.snapshot(), first);
  assert.equal(basket.lines(), first.lines);
  let calls = 0;
  const stop = basket.subscribe(() => calls++);
  const again = basket.subscribe(() => calls++);
  basket.add(serviceOne);
  assert.equal(calls, 2);
  const second = basket.snapshot();
  assert.notEqual(second, first);
  assert.equal(basket.snapshot(), second);
  assert.deepEqual(first, { lines: [], totals: { count: 0, minutes: 0, price: 0 } });
  stop();
  basket.remove("nothing");
  basket.clear();
  assert.equal(calls, 3);
  again();
  basket.add(serviceTwo);
  assert.equal(calls, 3);
  assert.ok(Object.isFrozen(second) && Object.isFrozen(second.lines) && Object.isFrozen(second.lines[0]) && Object.isFrozen(second.totals));
  assert.throws(() => (second.lines as unknown as unknown[]).push({}), TypeError);
  assert.throws(() => basket.subscribe("listener" as never), RangeError);
});

test("serialise and restoreBasket keep a basket across page loads; anything else gives an empty basket", () => {
  const basket = createBasket({ newId: counter() });
  basket.add(serviceOne);
  basket.add(serviceTwo);
  const text = basket.serialise();
  assert.deepEqual(JSON.parse(text), { format: 1, lines: [{ id: "line-1", ...serviceOne }, { id: "line-2", ...serviceTwo }] });
  const restored = restoreBasket(text, { newId: () => "line-3" });
  assert.deepEqual(restored.lines(), basket.lines());
  assert.deepEqual(restored.totals(), { count: 2, minutes: 125, price: 16500 });
  assert.deepEqual(restored.add(short), { ok: true, id: "line-3" });
  for (const bad of [null, "", "not json", "[]", "{\"format\":2,\"lines\":[]}", "{\"format\":1}", "{\"format\":1,\"lines\":{}}", "null", "42"]) {
    assert.deepEqual(restoreBasket(bad).lines(), [], String(bad));
  }
  const mixed = JSON.stringify({ format: 1, lines: [{ id: "a", ...serviceOne }, { id: "b", ...serviceOne, minutes: -5 }, { id: "a", ...serviceTwo }, { ...serviceTwo }, { id: "c", ...short }] });
  assert.deepEqual(restoreBasket(mixed).lines().map((line) => line.id), ["a", "c"]);
  assert.deepEqual(restoreBasket(mixed, { maximumLines: 1 }).lines().map((line) => line.id), ["a"]);
  assert.equal(restoreBasket(mixed, { gapMinutes: 0 }).totals().minutes, 105);
});

test("createBasket takes starting lines and refuses ones that are not lines", () => {
  const basket = createBasket({ lines: [{ id: "x", ...serviceOne }], newId: counter() });
  assert.deepEqual(basket.totals(), { count: 1, minutes: 60, price: 7000 });
  assert.throws(() => createBasket({ lines: [{ id: "x", ...serviceOne }, { id: "x", ...serviceTwo }] }), RangeError);
  assert.throws(() => createBasket({ lines: [serviceOne as never] }), RangeError);
  assert.throws(() => createBasket({ lines: [{ id: "x", ...serviceOne }, { id: "y", ...serviceTwo }], maximumLines: 1 }), RangeError);
  assert.throws(() => createBasket({ gapMinutes: -5 }), RangeError);
  assert.throws(() => createBasket({ newId: "id" as never }), RangeError);
});

test("parseRequestedLines reads posted lines as the reserve route did", () => {
  assert.deepEqual(parseRequestedLines([{ id: "1", ...serviceOne }, { itemSlug: "example-service-2", minutes: 60 }]),
    { ok: true, lines: [{ itemSlug: "example-service-1", minutes: 60, categorySlug: "example-category-1" }, { itemSlug: "example-service-2", minutes: 60, categorySlug: "" }] });
  // Prices and names in the request are never read: the server prices lines from the catalogue.
  assert.deepEqual(parseRequestedLines([{ ...serviceOne, price: 1, itemName: "Free" }]), { ok: true, lines: [{ itemSlug: "example-service-1", minutes: 60, categorySlug: "example-category-1" }] });
  assert.deepEqual(parseRequestedLines([{ ...serviceOne, categorySlug: 7 }]), { ok: true, lines: [{ itemSlug: "example-service-1", minutes: 60, categorySlug: "" }] });
  // Lengths are positive whole minutes, and slugs are slugs.
  for (const bad of [undefined, null, "lines", {}, [], [null], [{ minutes: 60 }], [{ itemSlug: "example-service-1" }], [{ itemSlug: "example-service-1", minutes: -60 }],
    [{ itemSlug: "example-service-1", minutes: 1.5 }], [{ itemSlug: "example-service-1", minutes: Infinity }], [{ itemSlug: "<script>", minutes: 60 }],
    [{ slug: "example-service-1", duration: 60 }]]) {
    assert.deepEqual(parseRequestedLines(bad), { ok: false, code: "INVALID_LINES" }, JSON.stringify(bad));
  }
  const many = Array.from({ length: 21 }, () => serviceOne);
  assert.deepEqual(parseRequestedLines(many), { ok: false, code: "INVALID_LINES" });
  assert.equal(parseRequestedLines(many.slice(0, 20)).ok, true);
  assert.deepEqual(parseRequestedLines(many.slice(0, 3), { maximumLines: 2 }), { ok: false, code: "INVALID_LINES" });
  assert.throws(() => parseRequestedLines([serviceOne], { maximumLines: 0 }), RangeError);
  const parsed = parseRequestedLines([serviceOne, serviceTwo]);
  assert.ok(parsed.ok && totalMinutes(parsed.lines, DEFAULT_SETTINGS.gapMinutes) === 125);
});

test("the example keeps Example Shop's basket in storage and posts it", () => {
  const storage = new Map<string, string>();
  const first = reservePage(storage);
  assert.deepEqual(first.totals, { count: 2, minutes: 125, price: 16500 });
  assert.deepEqual(first.server, { ok: true, lines: [{ itemSlug: "example-service-1", minutes: 60, categorySlug: "example-category-1" }, { itemSlug: "example-service-2", minutes: 60, categorySlug: "example-category-2" }] });
  assert.deepEqual(first.again, { count: 2, minutes: 125, price: 16500 });
  const second = reservePage(storage);
  assert.deepEqual(second.totals, { count: 4, minutes: 255, price: 33000 });
});
