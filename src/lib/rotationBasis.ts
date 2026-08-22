// What the view is turned about: five sets of three directions.
//
// The rotate buttons under the drawing turn the view a step at a time, and
// which three axes those steps are about is part of the control. The view's
// own are what the Bokeh prim view offers and are how a zone axis found by
// orbiting is brought upright; the other four are directions in the crystal,
// so that a cell can be looked down whatever the camera happens to be doing.
//
// A basis is only ever read as three Cartesian directions -- see
// `rotationBasisAxes` -- which is all `rotateViewAxesAbout` wants. Nothing
// here knows how far the view is turned, or which way.
//
// The three lattices are the same three the hover readout gives a site's
// coordinate in, and they behave as they do there: the prim's are the
// crystal's own and never move, while the unit cell's and the supercell's are
// the cells as they are drawn and turn as operations are applied.

import type {ViewAxes} from "./viewAxes.ts";

export type RotationBasis = "view" | "prim" | "unit" | "supercell" | "cart";

// What each is called on the control, which is the axes themselves rather than
// a name for them: three symbols say what one word -- "primitive" -- would
// leave the reader to work out, and they are the very labels the buttons
// beside the choice carry.
export const ROTATION_BASIS_LABELS: Record<RotationBasis, string> = {
  view: "b1, b2, b3",
  prim: "a, b, c",
  unit: "a', b', c'",
  supercell: "A, B, C",
  cart: "x, y, z",
};

// The three axes of each, in the order they are offered.
export const ROTATION_BASIS_AXIS_LABELS: Record<
  RotationBasis,
  [string, string, string]
> = {
  view: ["b1", "b2", "b3"],
  prim: ["a", "b", "c"],
  unit: ["a'", "b'", "c'"],
  supercell: ["A", "B", "C"],
  cart: ["x", "y", "z"],
};

// What each names, said in words: for the tooltip on the choice, and for the
// label a screen reader is given on a button whose face is one letter. A
// prime read aloud is not a word, and neither is the difference between `a`
// and `A`.
export const ROTATION_BASIS_SAID: Record<RotationBasis, string> = {
  view: "the view axes",
  prim: "the prim lattice vectors",
  unit: "the unit cell lattice vectors",
  supercell: "the supercell lattice vectors",
  cart: "the Cartesian axes",
};

// The order they are offered in: the view's own first, since a turn about the
// screen is the one asked for most and needs no cell at all, then the three
// lattices from the smallest cell out, and the Cartesian axes last -- the
// frame the readout numbers are in, which is the crystal's only by accident.
export const ROTATION_BASES: RotationBasis[] = [
  "view",
  "prim",
  "unit",
  "supercell",
  "cart",
];

// The lattices a basis may name, each as its vectors in rows -- a, b, c -- the
// form `geometry.lattice_vectors`, the unit cell's and the supercell's all
// take. Undefined for a cell that has not been fetched yet, or one being
// typed that names no cell at all.
export interface RotationLattices {
  prim?: number[][];
  unit?: number[][];
  supercell?: number[][];
}

// Whether the vectors are three directions and not a degenerate set: three
// rows of three finite numbers, none of them zero. A supercell being typed
// passes through matrices that give a flat cell, and a cell that is not there
// yet gives nothing at all.
function usable(vectors: number[][] | undefined): boolean {
  if (!vectors || vectors.length !== 3) {
    return false;
  }
  return vectors.every(
    (row) =>
      row.length === 3 &&
      row.every((x) => Number.isFinite(x)) &&
      Math.hypot(row[0], row[1], row[2]) > 1e-10,
  );
}

// The three directions a basis names, in Cartesian coordinates.
//
// Null for a basis whose cell has not arrived or does not name one, which is
// what keeps it from being chosen: with no lattice there is nothing to turn
// about. The view's own axes and the Cartesian axes are always there.
export function rotationBasisAxes(
  basis: RotationBasis,
  lattices: RotationLattices,
  viewAxes: ViewAxes,
): [number, number, number][] | null {
  if (basis === "view") {
    return [viewAxes.b1, viewAxes.b2, viewAxes.b3];
  }
  if (basis === "cart") {
    return [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  }
  const vectors = lattices[basis];
  if (!usable(vectors)) {
    return null;
  }
  return vectors!.map((row) => [row[0], row[1], row[2]] as [number, number, number]);
}

// Whether a basis can be chosen at all: the same question, without the camera,
// since neither of the two that need no lattice can ever be unavailable.
export function rotationBasisReady(
  basis: RotationBasis,
  lattices: RotationLattices,
): boolean {
  return basis === "view" || basis === "cart" || usable(lattices[basis]);
}
