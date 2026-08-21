// The transformations the Supercell settings hold, and the arithmetic between
// them.
//
// Three lattices are drawn -- the prim, the unit cell, and the supercell --
// and two integer matrices carry the drawing between them:
//
//     P->U   which cell the drawing is read and outlined in. Set by the unit
//            cell type: the identity for the prim's own cell, the conventional
//            cell of a centred lattice, or a matrix typed by hand.
//     U->S   how many unit cells the supercell is, along each of its own
//            vectors -- what a single `Mult.` was a scalar for.
//     P->S   the supercell itself, and the only one of the three the server is
//            ever asked about.
//
// Any two give the third, since `P->S = P->U * U->S`, and the settings hold
// exactly two: the unit cell, and whichever of the other two the SET toggle is
// on. The third follows, and is drawn but not typed into.
//
// **The one that follows is not always whole.** `U->S` is `P->U` inverted
// against `P->S`, and a supercell typed straight into `P->S` need be no whole
// number of the unit cells it is being read in. Half a cell along one vector
// is a true reading of what was typed, and it is written as a fraction rather
// than rounded into a lie. Everything the drawing is made from stays exact:
// `P->S` is a product of integers whichever matrix was typed, and `P->S` is
// what the server is asked about.
//
// The arithmetic is imported rather than written again: `primSummary` reads
// the same three matrices onto the block at the head of the rail, and one
// definition of a 3x3 product is better than two that could drift apart.
//
// The extension is explicit so that `node --test` can resolve this module.
import {determinant, multiply} from "./primSummary.ts";
import type {Matrix3} from "./primSummary.ts";

// Which of the two supercell transformations the boxes are typing into. The
// other is drawn beside it, held, as the result that follows.
export type SuperEdit = "unit_to_super" | "prim_to_super";

// How much of the matrix being typed is offered.
//
// "scale" is the old `Mult.`: one repeat count along all three vectors, so
// typing any of the three diagonal entries types all three. "diag" frees the
// three from each other, and "full" frees every entry.
export type SuperMode = "scale" | "diag" | "full";

// Which cell the drawing is read in. "general" is a matrix of the reader's
// own; the other two are matrices the page knows already.
export type UnitCellType = "primitive" | "conventional" | "general";

export const UNIT_CELL_TYPE_LABELS: Record<UnitCellType, string> = {
  primitive: "Primitive",
  conventional: "Conventional",
  general: "General",
};

// What the two toggles say. Caps and not words: they are read as one control
// each, in the shape `PERSP | ORTHO` takes over the drawing.
export const SUPER_EDIT_CAPS: {key: SuperEdit; label: string}[] = [
  {key: "unit_to_super", label: "U→S"},
  {key: "prim_to_super", label: "P→S"},
];

export const SUPER_MODE_CAPS: {key: SuperMode; label: string}[] = [
  {key: "scale", label: "×n"},
  {key: "diag", label: "diag"},
  {key: "full", label: "3×3"},
];

export const IDENTITY: Matrix3 = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// How far off a whole number an entry may be and still be taken as one.
//
// The rational entries this has to tell apart are `k / det(P->U)`, and a
// determinant is a handful of cells: nothing a real unit cell produces comes
// anywhere near this close to an integer without being one.
const WHOLE = 1e-9;

export function equalMatrix(m: Matrix3, n: Matrix3): boolean {
  return m.every((row, i) => row.every((x, j) => Math.abs(x - n[i][j]) < WHOLE));
}

export function isIntegerMatrix(m: Matrix3): boolean {
  return m.every((row) => row.every((x) => Math.abs(x - Math.round(x)) < WHOLE));
}

export function roundMatrix(m: Matrix3): Matrix3 {
  return m.map((row) => row.map((x) => Math.round(x)));
}

// `P->S` from the two that are set, which is exact: a product of two integer
// matrices, rounded only to shed whatever a float multiply left behind.
export function primToSuperOf(primToUnit: Matrix3, unitToSuper: Matrix3): Matrix3 {
  return roundMatrix(multiply(primToUnit, unitToSuper));
}

// `U->S` from the other two, which is not always whole.
//
// The adjugate over the determinant rather than a floating point inverse: with
// both matrices integer every entry is one integer divided by one integer, so
// a half comes out exactly 0.5 and a third is as near as a double gets, and
// `isIntegerMatrix` above can be trusted on the answer. Null when the unit
// cell is not a cell at all -- a matrix with no volume, which the settings
// allow to be typed on the way to one that has.
export function unitToSuperOf(
  primToUnit: Matrix3,
  primToSuper: Matrix3,
): Matrix3 | null {
  const det = determinant(primToUnit);
  if (det === 0 || !Number.isFinite(det)) {
    return null;
  }
  // The product first and the division last: everything up to here is integer
  // arithmetic, so a third comes out as one division of one integer by another
  // rather than as three of them multiplied together.
  const product = multiply(adjugateOf(primToUnit), primToSuper);
  return product.map((row) => row.map((x) => x / det));
}

// Which kind of cell a matrix is, for a page that has just opened or a state
// that has just been pasted.
//
// Only ever asked on the way in. While the page is running the kind is held
// apart from the matrix, because an operation turns the matrix without
// changing what kind of cell it is -- the image of a primitive cell is a
// primitive cell, written in turned coordinates -- and because "general" with
// an identity typed into it is still the reader's own cell to type on.
export function unitCellTypeOf(
  m: Matrix3,
  conventional: Matrix3 | null,
): UnitCellType {
  if (equalMatrix(m, IDENTITY)) {
    return "primitive";
  }
  if (conventional !== null && equalMatrix(m, conventional)) {
    return "conventional";
  }
  return "general";
}

// A cell turned by an operation of the prim's symmetry.
//
// `matrixFrac` is the operation in the prim's own fractional coordinates -- an
// integral site coordinate rep's matrix -- and the image of the cell `T` names
// is `R T`, the same product the server takes to name the supercell an
// operation lands on. Integer either way; the rounding sheds only what a float
// multiply leaves behind.
//
// Both cells turn together under one operation, and `U->S` does not turn at
// all: `S' = R S = R U M = U' M`.
export function turnedBy(matrixFrac: Matrix3, T: Matrix3): Matrix3 {
  return roundMatrix(multiply(matrixFrac, T));
}

// The classical adjoint: the transpose of the cofactor matrix, so that
// `adj(M) * M` is `det(M)` times the identity.
function adjugateOf(m: Matrix3): Matrix3 {
  const cofactor = (i: number, j: number): number => {
    const rows = [0, 1, 2].filter((r) => r !== i);
    const columns = [0, 1, 2].filter((c) => c !== j);
    const minor =
      m[rows[0]][columns[0]] * m[rows[1]][columns[1]] -
      m[rows[0]][columns[1]] * m[rows[1]][columns[0]];
    return (i + j) % 2 === 0 ? minor : -minor;
  };
  // Transposed on the way out: entry (i, j) of the adjugate is the cofactor of
  // (j, i).
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => cofactor(j, i)));
}

// A cell's three vectors in Cartesian coordinates, as rows.
//
// `latticeVectors` are the prim's, as the payloads carry them -- one vector
// per row -- and `T` is the integer matrix with `C = P T` for `P` the same
// vectors as *columns*. So the i-th vector of the cell is the i-th column of
// `T` read against the prim's rows, which is the transpose the two conventions
// meet at.
//
// Worth having rather than dividing the supercell the server sent: the answer
// is exact whatever `U->S` is, including a `U->S` that is no whole number of
// cells, and it needs nothing to have come back yet.
export function cellVectorsOf(latticeVectors: number[][], T: Matrix3): number[][] {
  return [0, 1, 2].map((i) =>
    [0, 1, 2].map((d) =>
      [0, 1, 2].reduce((sum, k) => sum + T[k][i] * latticeVectors[k][d], 0),
    ),
  );
}

// The matrix as a mode can write it.
//
// Narrowing is done on the press and not held back until something is typed:
// the boxes a mode does not offer read zero, and a zero on screen that the
// drawing is not using is the settings saying something untrue. Widening
// changes nothing, which is why the way up through the three costs nothing.
export function narrowedTo(mode: SuperMode, m: Matrix3): Matrix3 {
  if (mode === "full") {
    return m.map((row) => [...row]);
  }
  const diagonal =
    mode === "scale" ? [m[0][0], m[0][0], m[0][0]] : [m[0][0], m[1][1], m[2][2]];
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => (i === j ? diagonal[i] : 0)));
}

// The narrowest mode that writes this matrix, which is the mode a pasted state
// or a stepped-to supercell is met in. The state text carries the matrices and
// not the mode: a mode read back from text could contradict the matrix under
// it, and this cannot.
export function modeOf(m: Matrix3): SuperMode {
  if (!equalMatrix(m, narrowedTo("diag", m))) {
    return "full";
  }
  return m[0][0] === m[1][1] && m[1][1] === m[2][2] ? "scale" : "diag";
}

// The mode a matrix the page was *handed* is met in -- a step to an equivalent
// supercell, a canonical form, an operation's image.
//
// It only ever widens. A supercell arriving that the mode cannot write has to
// widen it, or the boxes would show entries the mode says are zero; a
// supercell arriving that a narrower mode could write is no reason to narrow,
// since a tour of equivalents passing through a diagonal one would otherwise
// take the toggle with it and hand back a different control each step.
export function widenedTo(mode: SuperMode, m: Matrix3): SuperMode {
  const rank: Record<SuperMode, number> = {scale: 0, diag: 1, full: 2};
  const needed = modeOf(m);
  return rank[needed] > rank[mode] ? needed : mode;
}

// One entry typed, under the mode it was typed in. In "scale" all three
// diagonal entries take it, which is what makes that mode a repeat count.
export function withEntry(
  mode: SuperMode,
  m: Matrix3,
  row: number,
  column: number,
  value: number,
): Matrix3 {
  const next = m.map((entries) => [...entries]);
  if (mode === "scale") {
    next[0][0] = value;
    next[1][1] = value;
    next[2][2] = value;
    return next;
  }
  next[row][column] = value;
  return next;
}

// The matrix as CASM writes one in an input file: whole rows, in row order,
// ready to paste.
export function matrixJson(m: Matrix3): string {
  const row = (entries: number[]) => `[${entries.map(entryJson).join(", ")}]`;
  return `[${m.map(row).join(", ")}]`;
}

function entryJson(x: number): string {
  return Math.abs(x - Math.round(x)) < WHOLE ? `${Math.round(x)}` : `${x}`;
}
