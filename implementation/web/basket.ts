import { rawSettings } from "./settings.ts";

export type Money = number;
export type BasketLine = { id: string; itemSlug: string; itemName: string; categorySlug: string; minutes: number; price: Money };
export type NewLine = Omit<BasketLine, "id">;
export type BasketTotals = { count: number; minutes: number; price: Money };
export type BasketSnapshot = { lines: readonly BasketLine[]; totals: BasketTotals };
export type BasketSettings = { gapMinutes: number; maximumLines: number };
export type BasketOptions = { gapMinutes?: number; maximumLines?: number; lines?: BasketLine[]; newId?: () => string };
export type AddResult = { ok: true; id: string } | { ok: false; code: "BASKET_FULL" | "INVALID_LINE" };
export type RequestedLine = { itemSlug: string; minutes: number; categorySlug: string };
export type RequestedLines = { ok: true; lines: RequestedLine[] } | { ok: false; code: "INVALID_LINES" };
export type Basket = {
  lines(): readonly BasketLine[];
  add(line: NewLine): AddResult;
  remove(id: string): boolean;
  clear(): void;
  totals(): BasketTotals;
  subscribe(listener: () => void): () => void;
  snapshot(): BasketSnapshot;
  serialise(): string;
};

export const DEFAULT_SETTINGS: BasketSettings = { gapMinutes: 5, maximumLines: 20 };
const LIMITS = { gapMinutes: [0, 240], maximumLines: [1, 100] } as const;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const FORMAT = 1;

// A value still in its {{name}} form (the source, before installation renders it) takes the default.
const unrendered = (value: unknown) => typeof value === "string" && /^\{\{[A-Za-z][A-Za-z0-9_.-]*\}\}$/.test(value);

function whole(name: keyof BasketSettings, value: unknown): number {
  const number = typeof value === "string" && /^[0-9]{1,9}$/.test(value) ? Number(value) : value;
  const [low, high] = LIMITS[name];
  if (typeof number !== "number" || !Number.isInteger(number) || number < low || number > high) {
    throw new RangeError(`${name} is a whole number from ${low} to ${high}`);
  }
  return number;
}

export function settingsFrom(raw: { gapMinutes?: unknown; maximumLines?: unknown }): BasketSettings {
  const pick = (name: keyof BasketSettings) => (raw[name] === undefined || unrendered(raw[name]) ? DEFAULT_SETTINGS[name] : whole(name, raw[name]));
  return { gapMinutes: pick("gapMinutes"), maximumLines: pick("maximumLines") };
}

export const installedSettings = (): BasketSettings => settingsFrom(rawSettings);

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const isMinutes = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;
const isPrice = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isName = (value: unknown): value is string => typeof value === "string" && value.trim() !== "" && value.length <= 500;
const isCategory = (value: unknown): value is string => value === "" || (typeof value === "string" && SLUG.test(value));

// The line's own fields, or null when one is missing or of the wrong kind.
function lineOf(value: unknown): NewLine | null {
  if (!isObject(value)) return null;
  const { itemSlug, itemName, categorySlug, minutes, price } = value;
  if (typeof itemSlug !== "string" || !SLUG.test(itemSlug) || !isName(itemName) || !isCategory(categorySlug) || !isMinutes(minutes) || !isPrice(price)) return null;
  return { itemSlug, itemName, categorySlug, minutes, price };
}

export function totalMinutes(lines: ReadonlyArray<{ minutes: number }>, gapMinutes: number): number {
  if (!Array.isArray(lines) || !lines.every((line) => isObject(line) && Number.isSafeInteger(line.minutes) && (line.minutes as number) >= 0)) {
    throw new RangeError("lines each have minutes, a whole number");
  }
  if (!Number.isSafeInteger(gapMinutes) || gapMinutes < 0) throw new RangeError("gapMinutes is a whole number, 0 or more");
  if (lines.length === 0) return 0;
  return lines.reduce((sum, line) => sum + line.minutes, 0) + gapMinutes * (lines.length - 1);
}

export function totalPrice(lines: ReadonlyArray<{ price: number }>): Money {
  if (!Array.isArray(lines) || !lines.every((line) => isObject(line) && Number.isSafeInteger(line.price))) {
    throw new RangeError("lines each have a price, a whole number of minor units");
  }
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  if (!Number.isSafeInteger(total)) throw new RangeError("the total price is too large");
  return total;
}

// The lines a reservation request posts, as the server may trust them: item slugs and lengths, never prices or names.
export function parseRequestedLines(raw: unknown, options: { maximumLines?: number } = {}): RequestedLines {
  const maximumLines = options.maximumLines === undefined ? installedSettings().maximumLines : whole("maximumLines", options.maximumLines);
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > maximumLines) return { ok: false, code: "INVALID_LINES" };
  const lines: RequestedLine[] = [];
  for (const value of raw) {
    if (!isObject(value) || typeof value.itemSlug !== "string" || !SLUG.test(value.itemSlug) || !isMinutes(value.minutes)) {
      return { ok: false, code: "INVALID_LINES" };
    }
    lines.push({ itemSlug: value.itemSlug, minutes: value.minutes, categorySlug: isCategory(value.categorySlug) ? value.categorySlug : "" });
  }
  return { ok: true, lines };
}

// A version 4 UUID; pages served over plain http have crypto.getRandomValues but not crypto.randomUUID.
export function randomId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function checkedOptions(options: BasketOptions): { gapMinutes: number; maximumLines: number; newId: () => string } {
  if (!isObject(options)) throw new RangeError("options is an object");
  const installed = installedSettings();
  const gapMinutes = options.gapMinutes === undefined ? installed.gapMinutes : whole("gapMinutes", options.gapMinutes);
  const maximumLines = options.maximumLines === undefined ? installed.maximumLines : whole("maximumLines", options.maximumLines);
  const newId = options.newId ?? randomId;
  if (typeof newId !== "function") throw new RangeError("newId is a function returning a new line id");
  return { gapMinutes, maximumLines, newId };
}

function basketOf(initial: BasketLine[], gapMinutes: number, maximumLines: number, newId: () => string): Basket {
  let lines: readonly BasketLine[] = Object.freeze(initial.map((line) => Object.freeze({ ...line })));
  let current: BasketSnapshot | null = null;
  const listeners = new Set<() => void>();
  const change = (next: BasketLine[]) => {
    lines = Object.freeze(next);
    current = null;
    for (const listener of [...listeners]) listener();
  };
  const snapshot = (): BasketSnapshot => {
    current ??= Object.freeze({ lines, totals: Object.freeze({ count: lines.length, minutes: totalMinutes(lines, gapMinutes), price: totalPrice(lines) }) });
    return current;
  };
  return {
    lines: () => lines,
    add(value) {
      const line = lineOf(value);
      if (line === null) return { ok: false, code: "INVALID_LINE" };
      if (lines.length >= maximumLines) return { ok: false, code: "BASKET_FULL" };
      const id = newId();
      if (typeof id !== "string" || id === "" || lines.some((other) => other.id === id)) throw new RangeError("newId gave an id that is empty or already in the basket");
      change([...lines, Object.freeze({ id, ...line })]);
      return { ok: true, id };
    },
    remove(id) {
      const next = lines.filter((line) => line.id !== id);
      if (next.length === lines.length) return false;
      change(next);
      return true;
    },
    clear() {
      if (lines.length > 0) change([]);
    },
    totals: () => snapshot().totals,
    subscribe(listener) {
      if (typeof listener !== "function") throw new RangeError("a listener is a function");
      const entry = () => listener();
      listeners.add(entry);
      return () => {
        listeners.delete(entry);
      };
    },
    snapshot,
    serialise: () => JSON.stringify({ format: FORMAT, lines }),
  };
}

// A basket in the page: lines added and removed, totals with a gap between items, and a snapshot that stays the same object until
// the lines change (what React's useSyncExternalStore needs).
export function createBasket(options: BasketOptions = {}): Basket {
  const { gapMinutes, maximumLines, newId } = checkedOptions(options);
  const initial = options.lines ?? [];
  if (!Array.isArray(initial) || initial.length > maximumLines) throw new RangeError(`lines is a list of at most ${maximumLines} basket lines`);
  const ids = new Set<string>();
  const lines = initial.map((value) => {
    const line = lineOf(value);
    const id = isObject(value) ? value.id : undefined;
    if (line === null || typeof id !== "string" || id === "" || ids.has(id)) throw new RangeError(`not a basket line: ${JSON.stringify(value)}`);
    ids.add(id);
    return { id, ...line };
  });
  return basketOf(lines, gapMinutes, maximumLines, newId);
}

// The basket serialise() wrote, kept by the page (in localStorage); lines that are no longer valid are left out, and text that is
// not a saved basket gives an empty one.
export function restoreBasket(text: string | null, options: Omit<BasketOptions, "lines"> = {}): Basket {
  const { gapMinutes, maximumLines, newId } = checkedOptions(options);
  let saved: unknown = null;
  try {
    saved = typeof text === "string" ? JSON.parse(text) : null;
  } catch {
    saved = null;
  }
  const lines: BasketLine[] = [];
  if (isObject(saved) && saved.format === FORMAT && Array.isArray(saved.lines)) {
    const ids = new Set<string>();
    for (const value of saved.lines) {
      const line = lineOf(value);
      const id = isObject(value) ? value.id : undefined;
      if (line === null || typeof id !== "string" || id === "" || id.length > 200 || ids.has(id) || lines.length >= maximumLines) continue;
      ids.add(id);
      lines.push({ id, ...line });
    }
  }
  return basketOf(lines, gapMinutes, maximumLines, newId);
}
