// Which cells to outline: the ones the atoms are actually in.
//
// The alternative, and what this replaces, is to outline the cells the
// *supercell* is made of and then move the whole outline by the translation
// the drawing has accumulated. That translation is not always a whole number
// of cells -- a screw, a glide, or a non-symmorphic rotoinversion leaves a
// fraction of one -- and no lattice can follow a fraction, so the outline took
// the whole cells and the atoms kept the rest. The two then disagreed by up to
// a cell, and atoms hung outside the cells that were supposed to hold them.
//
// Asking the atoms instead settles it, and the question to ask them is
// geometric: an atom is in the cell whose parallelepiped it is inside, which
// is `floor` of its coordinate in that cell's own fractional coordinates. Two
// things follow by construction, and they are the whole point -- **no atom is
// outside the cells drawn**, since every atom is in [0, 1) of the cell it is
// counted in, and **no cell is drawn empty**, since a cell is named only by an
// atom in it.
//
// It has to be geometric and not a matter of lattice points. Grouping the
// atoms' prim cells by which supercell their lattice *points* fall in gives a
// staircase of whole prim cells -- the right volume, the wrong shape -- while
// what is drawn is the supercell's parallelepiped, and for a supercell that is
// not diagonal the two part company at every slanted face.
//
// The consequence, accepted deliberately: the image of a block of whole cells
// is not a block of whole cells. Each basis site picks up a lattice
// translation of its own under an operation, and an operation that translates
// by a fraction of a cell leaves the atoms straddling its neighbours, so the
// outline gains cells holding only some of the atoms a full one would. That is
// what the crystal does; the alternative is atoms drawn outside their cells.
//
// The extension is explicit so that `node --test` can resolve this module.
import {invert, latticeMatrix} from "./viewAxes.ts";

// How far outside a cell a point may be and still count as inside it.
//
// Fractional, so this is a billionth of a cell. It is there for the atoms that
// sit exactly *on* a face -- a basis site at the cell corner, which most prims
// have -- where the rounding left by a chain of Cartesian rotations can put a
// coordinate a hair below zero and `floor` would then answer with the cell
// below. No real position comes this close to a face without being on it.
const FACE_TOLERANCE = 1e-9;

function dot(u: number[], v: number[]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

// The cells of the given lattice that hold the given atoms, each named once.
//
// `cellVectors` are the cell's three vectors in Cartesian coordinates, as rows
// -- the prim's, a unit cell's, or a supercell's, whichever is being outlined
// -- and `points` are the atoms as drawn, also Cartesian. The answer is the
// integer index of each occupied cell, in that cell's own lattice.
export function cellsHolding(
  cellVectors: number[][],
  points: number[][],
): number[][] {
  const inverse = invert(latticeMatrix(cellVectors));
  if (inverse === null) {
    return [];
  }

  const cells: number[][] = [];
  const seen = new Set<string>();
  for (const point of points) {
    const cell = [0, 1, 2].map((d) =>
      Math.floor(dot(inverse[d], point) + FACE_TOLERANCE),
    );
    const key = `${cell[0]},${cell[1]},${cell[2]}`;
    if (!seen.has(key)) {
      seen.add(key);
      cells.push(cell);
    }
  }
  return cells;
}

// Where a point sits in a cell, as a fractional coordinate.
//
// Not wrapped into [0, 1): a coordinate of 1.25 says the atom is a quarter of
// the way into the next cell along, which is a fact worth reading rather than
// one to fold away. What it is measured against is the caller's to choose --
// the prim cell, a unit cell, or the supercell -- since the same atom has a
// different coordinate in each and only the caller knows which is on screen.
//
// Those three are P, U = P T and S = U m, and which is which matters: P never
// transforms, while U and S turn with the crystal as operations are applied.
// `PrimStructureView`'s `placeOf` is where that is written down, and it is the
// one place that decides which of them a reading is against; this function
// only inverts what it is handed. `cellVectors` are rows, as the payloads hold
// them, and `latticeMatrix` transposes them into the column vector matrix the
// convention names.
export function fractionalIn(
  cellVectors: number[][],
  point: number[],
): [number, number, number] | null {
  const inverse = invert(latticeMatrix(cellVectors));
  if (inverse === null) {
    return null;
  }
  return [dot(inverse[0], point), dot(inverse[1], point), dot(inverse[2], point)];
}
