// Which cell an atom is in, checked against CASM's own coordinate conversion.
//
// `src/lib/drawnCells.ts` inverts the cell's vectors in the browser, because
// the atoms it asks about are ones the browser carried there -- a symmetry
// operation applied in the view moves atoms the server has never been told
// about, so there is no answer to fetch. What can be checked is the
// arithmetic, and `tools/drawn_cells_reference.py` drives CASM's
// `cartesian_to_fractional` and `fractional_within` over the same points.
//
// The case worth agreeing about is an atom sitting exactly on a cell face,
// which most prims have at every cell corner: both sides count it as being in
// the cell it is the low corner of, and both allow a coordinate a hair below a
// face to be on it. The fixed cases in `drawnCells.test.ts` say what the
// answers should be from first principles and do not need python; this file
// says CASM agrees.
//
// Requires python with libcasm-xtal installed, which casm-vis needs anyway --
// every view in it is drawn from data a CASM project server sends. Set
// CASMVIS_PYTHON to choose the interpreter.

import {before, describe, it} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

import {cellsHolding, fractionalIn} from "./drawnCells.ts";

const SCRIPT = fileURLToPath(
  new URL("../../tools/drawn_cells_reference.py", import.meta.url),
);
const PYTHON = process.env.CASMVIS_PYTHON ?? "python";

// Lattice vectors as rows a, b, c. The FCC primitive cell is the one that
// matters here -- SiGe_o's, where a supercell is sheared and a cell face is at
// no right angle to anything -- and the triclinic one shares no right angles
// at all. The cubic one is where the arithmetic can be read by eye.
const LATTICES: Record<string, number[][]> = {
  cubic: [
    [4.0, 0.0, 0.0],
    [0.0, 4.0, 0.0],
    [0.0, 0.0, 4.0],
  ],
  fcc: [
    [0.0, 2.715, 2.715],
    [2.715, 0.0, 2.715],
    [2.715, 2.715, 0.0],
  ],
  triclinic: [
    [4.0, 0.0, 0.0],
    [0.7, 3.3, 0.0],
    [0.4, -0.9, 6.1],
  ],
};

// Points to place, in each lattice's own fractional coordinates, converted to
// Cartesian before they are handed over: cell corners and faces, which is
// where the two implementations could differ; interior positions of the kind a
// basis site takes; and points well outside the first cell, in both
// directions, since a carried atom is under no obligation to stay near it.
const FRACTIONAL_POINTS: number[][] = [
  [0.0, 0.0, 0.0],
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 1.0],
  [-1.0, 0.0, 0.0],
  [0.5, 0.0, 0.0],
  [0.25, 0.25, 0.25],
  [0.125, 0.125, 0.125],
  [0.75, 0.75, 0.25],
  [1.25, 2.25, 3.25],
  [-0.25, -0.25, -0.25],
  [-1.25, 0.75, -2.5],
  [3.0, -3.0, 3.0],
  [7.875, -4.125, 0.625],
];

function toCartesian(lattice: number[][], frac: number[]): number[] {
  return [0, 1, 2].map((d) =>
    [0, 1, 2].reduce((sum, i) => sum + frac[i] * lattice[i][d], 0.0),
  );
}

interface ReferenceCase {
  frac: number[][];
  cells: number[][];
}

describe("the cell an atom is in, against CASM", () => {
  const names = Object.keys(LATTICES);
  const cases = names.map((lattice) => ({
    lattice,
    points: FRACTIONAL_POINTS.map((frac) => toCartesian(LATTICES[lattice], frac)),
  }));
  let reference: ReferenceCase[] = [];

  before(() => {
    const run = spawnSync(PYTHON, [SCRIPT], {
      input: JSON.stringify({lattices: LATTICES, cases}),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });

    if (run.error || run.status !== 0) {
      const reason = run.error ? run.error.message : run.stderr;
      assert.fail(
        `Could not run the reference implementation.\n\n` +
          `  ${PYTHON} ${SCRIPT}\n\n` +
          `It needs python with libcasm-xtal installed; set CASMVIS_PYTHON to ` +
          `choose the interpreter.\n\n${reason}`,
      );
    }

    reference = JSON.parse(run.stdout).cases as ReferenceCase[];
    assert.equal(reference.length, cases.length);
  });

  it("agrees on the fractional coordinate, unwrapped", (t) => {
    t.diagnostic(`${names.length} lattices, ${FRACTIONAL_POINTS.length} points each`);

    for (let i = 0; i < cases.length; i++) {
      const {lattice, points} = cases[i];
      for (let p = 0; p < points.length; p++) {
        const actual = fractionalIn(LATTICES[lattice], points[p]);
        assert.ok(actual !== null);
        for (let d = 0; d < 3; d++) {
          assert.ok(
            Math.abs(actual[d] - reference[i].frac[p][d]) < 1e-9,
            `${lattice} point ${p}, component ${d}: ` +
              `expected ${reference[i].frac[p][d]}, got ${actual[d]}`,
          );
        }
      }
    }
  });

  it("agrees on which cell holds each atom", () => {
    for (let i = 0; i < cases.length; i++) {
      const {lattice, points} = cases[i];
      for (let p = 0; p < points.length; p++) {
        // One point at a time, so a disagreement names the point.
        const actual = cellsHolding(LATTICES[lattice], [points[p]]);
        assert.deepEqual(
          actual[0],
          reference[i].cells[p],
          `${lattice} point ${p} at ${points[p]}`,
        );
      }
    }
  });

  it("agrees over a whole set at once, naming each cell once", () => {
    // What the view actually calls: every atom in one pass, and a cell that
    // holds several of them named once.
    for (let i = 0; i < cases.length; i++) {
      const {lattice, points} = cases[i];
      const actual = cellsHolding(LATTICES[lattice], points);
      const expected = [
        ...new Set(reference[i].cells.map((cell) => cell.join(","))),
      ];
      assert.deepEqual(
        actual.map((cell) => cell.join(",")).sort(),
        expected.sort(),
        lattice,
      );
    }
  });
});
