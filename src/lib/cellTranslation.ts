// Moving a drawn block of cells, and the translations a symmetry operation
// leaves the atoms carrying.
//
// Two things live here, and they are the same arithmetic seen twice: a
// translation of the drawing is only something the *lattice* can follow when
// it is a whole number of cells, because a lattice translation is what carries
// lattice points onto lattice points. Anything less than that is the atoms'
// alone.
//
// Kept clear of the payload module so that it depends on nothing but the
// lattice arithmetic next door, and can be tested on its own.

// The extension is explicit so that `node --test` can resolve this module,
// which is what lets the arithmetic here be tested without a bundler.
import {fromCartesian, invert, latticeMatrix, toCartesian} from "./viewAxes.ts";

// How many prim cells to shift a drawn supercell by, to bring the Cartesian
// origin from the corner it sits at to the middle of the cell.
//
// Column `j` of `T` is the `j`-th supercell vector in prim lattice
// coordinates, so the three columns summed is the corner-to-corner diagonal
// and half of that is the middle of the cell.
//
// The shift is whole prim cells, which is what keeps every drawn site a site
// of the crystal: a fractional shift would draw atoms where the crystal has
// none, and a symmetry operation would then carry them to positions that are
// not sites either. That is what makes the centering approximate -- the origin
// lands within half a prim cell of the middle rather than exactly on it.
//
// Rounded **down**, which is the better half of that approximation. A prim
// usually has a basis site at the cell origin, so flooring tends to leave an
// atom *on* the Cartesian origin -- the very point the operations turn about
// -- and to spread the cells evenly around it. An odd multiplier shows the
// difference: three cells along a vector floor to one cell of shift and sit at
// -1, 0, 1, while rounding up gives two and sits them at -2, -1, 0, a whole
// cell off centre. An even multiplier halves exactly and is unaffected.
export function centeringCellShift(T: number[][]): [number, number, number] {
  return [0, 1, 2].map((i) =>
    Math.floor(0.5 * (T[i][0] + T[i][1] + T[i][2])),
  ) as [number, number, number];
}

export const NO_CELL_SHIFT: [number, number, number] = [0, 0, 0];

export const NO_TRANSLATION: [number, number, number] = [0.0, 0.0, 0.0];

// The rotation of a structure that has not been turned, as its rows.
export const NO_ROTATION: number[][] = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
];

// The turn `second` leaves after `first`, both Cartesian and held as rows.
// Applying an operation to a structure that has already been turned composes
// with what it carries, which is what lets one matrix stand for a whole run of
// them.
export function composeRotations(second: number[][], first: number[][]): number[][] {
  return [0, 1, 2].map((i) =>
    [0, 1, 2].map(
      (j) =>
        second[i][0] * first[0][j] +
        second[i][1] * first[1][j] +
        second[i][2] * first[2][j],
    ),
  );
}

// Where centering puts the drawing, in Cartesian coordinates: the whole cells
// of `centeringCellShift`, taken off, so that the middle of the cell lands on
// the origin.
export function centeringOffset(
  T: number[][],
  latticeVectors: number[][],
): [number, number, number] {
  const whole = toCartesian(
    centeringCellShift(T),
    "frac_prim",
    latticeMatrix(latticeVectors),
  );
  return [-whole[0], -whole[1], -whole[2]];
}

// A translation the atoms have been carried by, split into the part the
// lattice can follow and the part it cannot.
export interface CellTranslationSplit {
  // The translation in prim lattice coordinates, which is what says whether it
  // is a fraction of a cell or a whole number of them.
  fractional: [number, number, number];

  // Whole prim cells. The drawn lattice moves by this much and no more: a
  // lattice translation carries the lattice points onto lattice points, so it
  // is the only part of a translation the lattice can take up while still
  // being drawn on its own points.
  cells: [number, number, number];

  // What is left over, in Cartesian coordinates: less than one cell along each
  // lattice vector. The atoms carry this alone, which is what leaves them
  // standing off the cell corners by exactly the fraction a screw or a glide
  // translates by.
  remainder: [number, number, number];
}

// Below this a fractional coordinate counts as having reached the next whole
// cell. Far tighter than any real fraction of a cell, and loose enough for a
// translation accumulated over a long run of operations.
const CELL_TOLERANCE = 1e-6;

// Split a Cartesian translation of the atoms into whole cells and a remainder.
//
// Applying a screw or a glide leaves the atoms translated by a fraction of a
// lattice vector, and no shift of the lattice can follow that: moving the
// lattice by a fraction would draw its points where the crystal has none. So
// the lattice takes the whole cells and the atoms keep the fraction, standing
// off the cell corners by exactly what the operation translates by. Apply the
// operation enough times -- twice for a half, four times for a quarter -- and
// the fraction comes back round to a whole cell, which the lattice then takes
// up, and the atoms sit back on their corners.
export function splitCellTranslation(
  translation: number[],
  latticeVectors: number[][],
): CellTranslationSplit {
  const P = latticeMatrix(latticeVectors);
  const P_inv = invert(P);
  if (P_inv === null) {
    // A degenerate lattice is not something to draw a translation in.
    return {
      fractional: NO_TRANSLATION,
      cells: NO_CELL_SHIFT,
      remainder: NO_TRANSLATION,
    };
  }

  const fractional = fromCartesian(translation, "frac_prim", P_inv) as [
    number,
    number,
    number,
  ];
  // Rounded down, not to nearest: a half is *not* yet a whole cell, and the
  // lattice waits where it is until the second application of a 2_1 screw
  // brings the atoms round to it. The tolerance is what lets an accumulation
  // that has landed a hair under a whole cell count as having reached it.
  const cells = fractional.map((x) => Math.floor(x + CELL_TOLERANCE)) as [
    number,
    number,
    number,
  ];
  const whole = toCartesian(cells, "frac_prim", P);

  return {
    fractional,
    cells,
    remainder: [
      translation[0] - whole[0],
      translation[1] - whole[1],
      translation[2] - whole[2],
    ],
  };
}

// A symmetry operation undone: the operation that carries every atom back to
// where it set out from.
//
// An operation takes an atom at Cartesian x to `R x + tau`, so the one that
// brings it back is `R^-1 x - R^-1 tau`, and `R^-1` is `R` transposed -- the
// Cartesian matrix of a crystal symmetry operation is orthogonal.
//
// This is built rather than looked up, and that is the point of it. The
// inverse *is* in the factor group, and its index comes with every operation
// the server serves, but CASM brings each element's translation inside the
// unit cell, so what is stored against the inverse of a screw or a glide is
// `-R^-1 tau` plus a lattice vector. That is the same operation -- it lands
// every atom on the same site -- but it is not the step back: a 6_3 screw
// undone by it slides the atoms half a cell further along the axis instead of
// half a cell back down it. Composing here instead makes "back" exactly undo
// "forward", which is what the running translation is counting on.
export function invertOperation(
  matrix: number[][],
  translation: number[],
): {matrix: number[][]; translation: [number, number, number]} {
  const inverse = [0, 1, 2].map((i) => [0, 1, 2].map((j) => matrix[j][i]));
  return {
    matrix: inverse,
    translation: [0, 1, 2].map(
      (i) =>
        -(
          inverse[i][0] * translation[0] +
          inverse[i][1] * translation[1] +
          inverse[i][2] * translation[2]
        ),
    ) as [number, number, number],
  };
}

// Where an operation carries a translation that has already been accumulated:
// the atoms already stand `translation` from where the cells put them, and the
// operation turns that offset as it turns everything else before adding its
// own. This is the translation part of composing two space group operations.
export function accumulateTranslation(
  translation: number[],
  matrix: number[][],
  operationTranslation: number[],
): [number, number, number] {
  return [0, 1, 2].map(
    (i) =>
      matrix[i][0] * translation[0] +
      matrix[i][1] * translation[1] +
      matrix[i][2] * translation[2] +
      operationTranslation[i],
  ) as [number, number, number];
}

