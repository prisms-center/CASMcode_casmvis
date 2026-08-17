// Fixed cases for choosing the cells to outline from the atoms in them.
//
// The two properties all of these are really about, both true by construction
// and both worth pinning because the code that came before had neither: **no
// atom is outside the cells drawn**, and **no cell is drawn empty**.
//
// The lattice is cubic with a = 4 wherever the arithmetic should be readable,
// and sheared where the shape of the cell is the point -- a supercell that is
// not diagonal is where counting by lattice point rather than by geometry went
// wrong, drawing boxes with nothing in them and leaving atoms outside the box
// they were counted in.
//
// `drawnCells.reference.test.ts` checks the same arithmetic against CASM's own.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {cellsHolding, fractionalIn} from "./drawnCells.ts";

const A = 4.0;

// Rows a, b, c, as the prim geometry payload holds them.
const CUBIC = [
  [A, 0.0, 0.0],
  [0.0, A, 0.0],
  [0.0, 0.0, A],
];

// A supercell of two of those cells, leaning along a: its faces cut across the
// cubic cells rather than lining up with them.
const SHEARED = [
  [A, 0.0, 0.0],
  [A, 2.0 * A, 0.0],
  [0.0, 0.0, A],
];

function sorted(cells: number[][]): string[] {
  return cells.map((p) => p.join(",")).sort();
}

describe("the cells the atoms are in", () => {
  it("puts an atom on a cell corner in the cell it is the low corner of", () => {
    // The convention CASM draws by: a site at a corner belongs to its own
    // cell, not repeated in the seven others that share the point.
    assert.deepEqual(sorted(cellsHolding(CUBIC, [[0.0, 0.0, 0.0]])), ["0,0,0"]);
    assert.deepEqual(sorted(cellsHolding(CUBIC, [[A, 0.0, 0.0]])), ["1,0,0"]);
  });

  it("holds an atom a hair below a face on the face", () => {
    // What the tolerance is for. A chain of Cartesian rotations leaves an atom
    // that should be exactly on a corner a rounding below it, and the cell
    // below is the wrong answer -- it would draw a whole extra layer of cells,
    // each holding nothing but that face.
    const nudged = -1e-13;
    assert.deepEqual(
      sorted(cellsHolding(CUBIC, [[nudged, nudged, nudged]])),
      ["0,0,0"],
    );
  });

  it("counts cells below the origin as negative", () => {
    assert.deepEqual(sorted(cellsHolding(CUBIC, [[-1.0, 0.0, 0.0]])), ["-1,0,0"]);
    assert.deepEqual(sorted(cellsHolding(CUBIC, [[-A, 0.0, 0.0]])), ["-1,0,0"]);
    assert.deepEqual(
      sorted(cellsHolding(CUBIC, [[-A - 1.0, 0.0, 0.0]])),
      ["-2,0,0"],
    );
  });

  it("names each cell once however many atoms it holds", () => {
    const cells = cellsHolding(CUBIC, [
      [0.0, 0.0, 0.0],
      [1.0, 1.0, 1.0],
      [2.0, 3.0, 1.0],
      [A, 0.0, 0.0],
    ]);
    assert.deepEqual(sorted(cells), ["0,0,0", "1,0,0"]);
  });

  it("counts in a sheared cell by where the atom is, not by which cubic cell", () => {
    // The bug this replaced. This atom is in the second cubic cell along b,
    // and its lattice point (0, 1, 0) would be grouped into the sheared cell
    // (0, 0, 0) -- but geometrically it is over the slanted face, in the
    // sheared cell to the left.
    const atom = [1.0, A + 1.0, 1.0];
    assert.deepEqual(sorted(cellsHolding(SHEARED, [atom])), ["-1,0,0"]);
  });

  it("gives nothing for a degenerate cell", () => {
    const flat = [
      [A, 0.0, 0.0],
      [A, 0.0, 0.0],
      [0.0, 0.0, A],
    ];
    assert.deepEqual(cellsHolding(flat, [[1.0, 1.0, 1.0]]), []);
  });

  it("holds every atom inside the cell it names, sheared or not", () => {
    // The property itself, checked for both: the atom's coordinate in the cell
    // it is counted in is in [0, 1). These atoms are the image of a block
    // under an operation that inverts it and translates by an eighth of a
    // cell, which is what used to leave them outside.
    const atoms: number[][] = [];
    for (let i = -2; i <= 2; i++) {
      for (let j = -2; j <= 2; j++) {
        for (const basis of [0.0, 0.25]) {
          const x = [(i + basis) * A, (j + basis) * A, basis * A];
          atoms.push(x.map((v) => -v + A / 8.0));
        }
      }
    }

    for (const cell of [CUBIC, SHEARED]) {
      const held = new Set(sorted(cellsHolding(cell, atoms)));
      for (const atom of atoms) {
        const frac = fractionalIn(cell, atom);
        assert.ok(frac !== null);
        const index = frac.map((x) => Math.floor(x + 1e-9));
        assert.ok(
          held.has(index.join(",")),
          `the atom at ${atom} is in cell ${index}, which is outlined`,
        );
        for (let d = 0; d < 3; d++) {
          const within = frac[d] - index[d];
          assert.ok(
            within >= -1e-9 && within < 1.0,
            `the atom at ${atom} is at ${within} of its cell along ${d}`,
          );
        }
      }
    }
  });

  it("names no cell that holds nothing", () => {
    // The other half of the same property: every cell drawn was named by an
    // atom, so there is one in it.
    const atoms = [
      [0.0, 0.0, 0.0],
      [3.0 * A, 0.0, 0.0],
    ];
    // Not the two cells between them, which hold nothing.
    assert.deepEqual(sorted(cellsHolding(CUBIC, atoms)), ["0,0,0", "3,0,0"]);
  });
});

describe("where an atom sits in a cell", () => {
  it("is not wrapped, so a cell along reads as more than one", () => {
    // What the readout is for: an atom a quarter of the way into the cell two
    // along reads 2.25, and folding that to 0.25 would throw away which cell
    // it is in -- the thing a reader is most likely to be looking for.
    const frac = fractionalIn(CUBIC, [2.25 * A, 0.5 * A, 0.0]);
    assert.deepEqual(frac, [2.25, 0.5, 0.0]);
  });

  it("reads negative below the origin", () => {
    const frac = fractionalIn(CUBIC, [-0.25 * A, 0.0, -3.0 * A]);
    assert.deepEqual(frac, [-0.25, 0.0, -3.0]);
  });

  it("is measured against whichever cell it is given", () => {
    // The same atom, in the prim cell and in a supercell of it: one point, two
    // coordinates, and the caller says which is wanted.
    const atom = [A, 0.0, 0.0];
    assert.deepEqual(fractionalIn(CUBIC, atom), [1.0, 0.0, 0.0]);
    assert.deepEqual(fractionalIn(SHEARED, atom), [1.0, 0.0, 0.0]);
    const along_b = [A, 2.0 * A, 0.0];
    assert.deepEqual(fractionalIn(CUBIC, along_b), [1.0, 2.0, 0.0]);
    assert.deepEqual(fractionalIn(SHEARED, along_b), [0.0, 1.0, 0.0]);
  });

  it("gives nothing for a degenerate cell", () => {
    const flat = [
      [A, 0.0, 0.0],
      [A, 0.0, 0.0],
      [0.0, 0.0, A],
    ];
    assert.equal(fractionalIn(flat, [1.0, 1.0, 1.0]), null);
  });
});
