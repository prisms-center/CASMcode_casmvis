// A viewer's state as text: the layout it is written in, and the readers that
// take it back.
//
// Shared by the prim viewer and the enumerations viewer, which write different
// states in the same form. What is here is everything that does not depend on
// *which* settings are being carried -- how a number is rounded, how a matrix
// is laid out, what "expected three numbers" says -- and nothing that names a
// setting. Each viewer's own module names its groups and its fields and calls
// these; see `primViewState.ts` and `enumViewState.ts`.
//
// Read tolerantly in one way and strictly in another. A group or a field that
// is not there is left as it stands, so a fragment names one thing and says
// nothing about the rest; but a value that is not one of the choices, or a
// matrix that is not three by three, is an error and not a setting quietly
// dropped -- the point of restoring is to know what the view is now, and a
// control silently left where it was would be a lie about that.
//
// Everything here is data: the readers take `unknown` and say what they found,
// and nothing reaches a setter until all of it has been read.

// Every value a choice may take, kept as a record of its type rather than a
// list: adding a choice to one of these unions without adding it here does not
// compile. Callers pass type-only imports, so none of this reaches for a view
// -- which would bring three.js along and put the module out of reach of a
// test.
export function members<T extends string>(all: Record<T, null>): T[] {
  return Object.keys(all) as T[];
}

// -- Writing --

// The state as text: JSON, laid out to be read. The version goes first, ahead
// of whatever the caller is carrying.
export function formatViewStateText(
  version: number,
  state: object,
): string {
  return stringify(rounded({version, ...state}), "");
}

// How many decimals a number is written to.
//
// The camera's axes are the reason there is a limit at all: a view that has
// been dragged into place carries a tail of floating point with it, and
// "4.440892098500626e-16" is zero to anyone reading -- and to the view, which
// squares the axes up again when it takes them back. Six decimals is far finer
// than the tolerance any of this is worked out to.
const DECIMALS = 6;

function rounded(value: unknown): unknown {
  if (typeof value === "number") {
    return Number(value.toFixed(DECIMALS));
  }
  if (Array.isArray(value)) {
    return value.map(rounded);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, rounded(item)]),
    );
  }
  return value;
}

// JSON.stringify's own layout puts every number of a matrix on a line of its
// own, which turns a three by three into fifteen lines and hides the shape of
// it. Here a row of numbers stays on one line and nothing else does.
function stringify(value: unknown, indent: string): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  const inner = `${indent}  `;

  if (Array.isArray(value)) {
    if (value.length === 0) {
      return "[]";
    }
    if (value.every((item) => item === null || typeof item !== "object")) {
      return `[${value.map((item) => JSON.stringify(item)).join(", ")}]`;
    }
    const items = value.map((item) => `${inner}${stringify(item, inner)}`);
    return `[\n${items.join(",\n")}\n${indent}]`;
  }

  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  if (entries.length === 0) {
    return "{}";
  }
  const lines = entries.map(
    ([key, item]) => `${inner}${JSON.stringify(key)}: ${stringify(item, inner)}`,
  );
  return `{\n${lines.join(",\n")}\n${indent}}`;
}

// -- Reading --

// A group with nothing read out of it is not a group: `{"markers": {}}` says
// nothing about the markers, and a field left undefined is one the state does
// not name. Neither belongs in what comes back, which is read field by field by
// whoever applies it.
export function group<T extends object>(fields: T): T | undefined {
  const named = Object.entries(fields).filter(([, value]) => value !== undefined);
  return named.length === 0 ? undefined : (Object.fromEntries(named) as T);
}

export function readObject(
  value: unknown,
  where: string,
  problems: string[],
): Record<string, unknown> | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    problems.push(`${where}: expected a group of settings, in braces.`);
    return undefined;
  }
  return value as Record<string, unknown>;
}

export function readString(
  value: unknown,
  where: string,
  problems: string[],
): string | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    problems.push(`${where}: expected text.`);
    return undefined;
  }
  return value;
}

export function readBoolean(
  value: unknown,
  where: string,
  problems: string[],
): boolean | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "boolean") {
    problems.push(`${where}: expected true or false.`);
    return undefined;
  }
  return value;
}

export function readChoice<T extends string>(
  value: unknown,
  allowed: T[],
  where: string,
  problems: string[],
): T | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    problems.push(`${where}: expected one of ${allowed.join(", ")}.`);
    return undefined;
  }
  return value as T;
}

export function readNumber(
  value: unknown,
  where: string,
  problems: string[],
  bounds: {min?: number; max?: number; integer?: boolean},
): number | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    problems.push(`${where}: expected a number.`);
    return undefined;
  }
  if (bounds.integer && !Number.isInteger(value)) {
    problems.push(`${where}: expected a whole number.`);
    return undefined;
  }
  if (
    (bounds.min !== undefined && value < bounds.min) ||
    (bounds.max !== undefined && value > bounds.max)
  ) {
    const range =
      bounds.max === undefined
        ? `${bounds.min} or more`
        : `between ${bounds.min} and ${bounds.max}`;
    problems.push(`${where}: expected ${range}.`);
    return undefined;
  }
  return value;
}

export function readVector(
  value: unknown,
  where: string,
  problems: string[],
  options: {integer?: boolean} = {},
): number[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length !== 3) {
    problems.push(`${where}: expected three numbers.`);
    return undefined;
  }
  const read = value.map((entry, i) =>
    readNumber(entry, `${where}[${i}]`, problems, {integer: options.integer}),
  );
  return read.every((entry) => entry !== undefined)
    ? (read as number[])
    : undefined;
}

// Rows of three, whole numbers unless said otherwise: the matrices a viewer
// names are a transformation to a supercell, the two vectors of a chosen grid
// cell, and a site coordinate rep, all of them integer -- and a Cartesian
// rotation, which is not.
export function readMatrix(
  value: unknown,
  where: string,
  problems: string[],
  rows = 3,
  options: {integer?: boolean} = {},
): number[][] | undefined {
  const integer = options.integer ?? true;
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value) || value.length !== rows) {
    const said: Record<number, string> = {2: "two", 3: "three"};
    problems.push(
      `${where}: expected ${said[rows] ?? rows} rows of three` +
        `${integer ? " whole" : ""} numbers.`,
    );
    return undefined;
  }
  const read = value.map((row, i) =>
    readVector(row, `${where}[${i}]`, problems, {integer}),
  );
  return read.every((row) => row !== undefined)
    ? (read as number[][])
    : undefined;
}
