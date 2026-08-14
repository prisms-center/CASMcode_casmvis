// Fixed cases for the translation the atoms carry after a symmetry operation.
//
// The behaviour these pin down: the atoms are left where an operation put
// them, and only the whole cells of that translation are passed to the
// lattice, which can follow them without leaving its own points. So a screw
// with a half translation shows the atoms half a cell off their corners after
// one application, and back on them after two -- the lattice having moved one
// whole cell to catch up.
//
// The lattice used is cubic with a = 4, so a fractional coordinate and a
// Cartesian one differ only by that factor and the arithmetic can be read.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  accumulateTranslation,
  centeringCellShift,
  composeRotations,
  invertOperation,
  splitCellTranslation,
} from "./cellTranslation.ts";

const A = 4.0;

// Rows a, b, c, as the prim geometry payload holds them.
const CUBIC = [
  [A, 0.0, 0.0],
  [0.0, A, 0.0],
  [0.0, 0.0, A],
];

// A half turn about x_3, which is what a 2_1 screw along x_3 turns by.
const TWOFOLD_Z = [
  [-1.0, 0.0, 0.0],
  [0.0, -1.0, 0.0],
  [0.0, 0.0, 1.0],
];

// A quarter turn about x_3, for a 4_1 screw.
const FOURFOLD_Z = [
  [0.0, -1.0, 0.0],
  [1.0, 0.0, 0.0],
  [0.0, 0.0, 1.0],
];

const IDENTITY = [
  [1.0, 0.0, 0.0],
  [0.0, 1.0, 0.0],
  [0.0, 0.0, 1.0],
];

const TOLERANCE = 1e-9;

function closeTo(actual: number, expected: number, what: string): void {
  assert.ok(
    Math.abs(actual - expected) < TOLERANCE,
    `${what}: expected ${expected}, got ${actual}`,
  );
}

function vectorCloseTo(actual: number[], expected: number[], what: string): void {
  for (let i = 0; i < expected.length; i++) {
    closeTo(actual[i], expected[i], `${what}[${i}]`);
  }
}

describe("a translation is split into cells the lattice can follow", () => {
  it("keeps a fraction on the atoms and moves no cells", () => {
    // Half of c.
    const split = splitCellTranslation([0.0, 0.0, A / 2.0], CUBIC);
    vectorCloseTo(split.fractional, [0.0, 0.0, 0.5], "fractional");
    assert.deepEqual(split.cells, [0, 0, 0]);
    vectorCloseTo(split.remainder, [0.0, 0.0, A / 2.0], "remainder");
  });

  it("hands a whole cell to the lattice and leaves the atoms on their corners", () => {
    const split = splitCellTranslation([0.0, 0.0, A], CUBIC);
    vectorCloseTo(split.fractional, [0.0, 0.0, 1.0], "fractional");
    assert.deepEqual(split.cells, [0, 0, 1]);
    vectorCloseTo(split.remainder, [0.0, 0.0, 0.0], "remainder");
  });

  it("rounds down, so a half cell is not yet a whole one", () => {
    // The lattice waits where it is: rounding to nearest would move it after
    // one application of a 2_1 screw, when the atoms are still half a cell off.
    const split = splitCellTranslation([0.0, 0.0, 0.5 * A], CUBIC);
    assert.deepEqual(split.cells, [0, 0, 0]);
  });

  it("takes the whole cells out of a translation of more than one", () => {
    const split = splitCellTranslation([0.0, 0.0, 2.25 * A], CUBIC);
    assert.deepEqual(split.cells, [0, 0, 2]);
    vectorCloseTo(split.remainder, [0.0, 0.0, 0.25 * A], "remainder");
  });

  it("never leaves the atoms more than a cell from the lattice", () => {
    for (const z of [0.1, 0.5, 0.9, 1.4, 3.75, 7.2]) {
      const split = splitCellTranslation([0.0, 0.0, z * A], CUBIC);
      const fraction = split.remainder[2] / A;
      assert.ok(
        fraction >= -TOLERANCE && fraction < 1.0,
        `a remainder of ${fraction} cells is not inside one cell`,
      );
    }
  });
});

describe("a 2_1 screw brings the lattice back after two applications", () => {
  // `2 (0 0 1/2)`: a half turn about x_3, sliding half of c along it.
  const TAU = [0.0, 0.0, A / 2.0];

  it("stands the atoms half a cell off after one", () => {
    const carried = accumulateTranslation([0, 0, 0], TWOFOLD_Z, TAU);
    const split = splitCellTranslation(carried, CUBIC);
    vectorCloseTo(split.fractional, [0.0, 0.0, 0.5], "after one");
    assert.deepEqual(split.cells, [0, 0, 0]);
  });

  it("puts them back on their corners after two, a cell further along", () => {
    let carried = accumulateTranslation([0, 0, 0], TWOFOLD_Z, TAU);
    carried = accumulateTranslation(carried, TWOFOLD_Z, TAU);

    // The square of the screw is the lattice translation c, and nothing else:
    // the half turn carries the first slide onto itself, since it is along the
    // very axis it turns about.
    vectorCloseTo(carried, [0.0, 0.0, A], "the square of the screw");

    const split = splitCellTranslation(carried, CUBIC);
    assert.deepEqual(split.cells, [0, 0, 1]);
    vectorCloseTo(split.remainder, [0.0, 0.0, 0.0], "remainder");
  });
});

describe("a 4_1 screw takes four applications", () => {
  // `4+ (0 0 1/4)`: a quarter turn about x_3, sliding a quarter of c.
  const TAU = [0.0, 0.0, A / 4.0];

  it("catches up only on the fourth", () => {
    const expected = [0.25, 0.5, 0.75, 1.0];
    let carried: number[] = [0, 0, 0];
    for (let step = 0; step < 4; step++) {
      carried = accumulateTranslation(carried, FOURFOLD_Z, TAU);
      const split = splitCellTranslation(carried, CUBIC);
      closeTo(split.fractional[2], expected[step], `after ${step + 1}`);
      assert.deepEqual(
        split.cells,
        step === 3 ? [0, 0, 1] : [0, 0, 0],
        `cells after ${step + 1}`,
      );
    }
  });
});

describe("the running translation is turned by what is applied to it", () => {
  it("a rotation carries an offset around with the atoms", () => {
    // Atoms standing half a cell along a, turned by a quarter turn about x_3,
    // stand half a cell along b.
    const carried = accumulateTranslation([A / 2.0, 0.0, 0.0], FOURFOLD_Z, [
      0, 0, 0,
    ]);
    vectorCloseTo(carried, [0.0, A / 2.0, 0.0], "turned offset");
  });

  it("an operation with no translation of its own adds none", () => {
    const carried = accumulateTranslation([0.0, 0.0, A / 2.0], IDENTITY, [
      0, 0, 0,
    ]);
    vectorCloseTo(carried, [0.0, 0.0, A / 2.0], "unchanged");
  });
});

describe("turns compose, so one matrix stands for a run of operations", () => {
  it("two quarter turns about x_3 make a half turn", () => {
    const twice = composeRotations(FOURFOLD_Z, FOURFOLD_Z);
    for (let i = 0; i < 3; i++) {
      vectorCloseTo(twice[i], TWOFOLD_Z[i], `row ${i}`);
    }
  });

  it("four of them come back to where they started", () => {
    let turned = IDENTITY;
    for (let n = 0; n < 4; n++) {
      turned = composeRotations(FOURFOLD_Z, turned);
    }
    for (let i = 0; i < 3; i++) {
      vectorCloseTo(turned[i], IDENTITY[i], `row ${i}`);
    }
  });

  it("applies the new turn after the one already carried", () => {
    // A half turn about x_3 after a quarter turn is a three-quarter turn, and
    // the order matters for anything that does not share an axis: x_1 goes to
    // x_2 under the quarter turn, and on to -x_2 under the half.
    const carried = composeRotations(TWOFOLD_Z, FOURFOLD_Z);
    const x1 = [1.0, 0.0, 0.0];
    const turned = [0, 1, 2].map(
      (i) => carried[i][0] * x1[0] + carried[i][1] * x1[1] + carried[i][2] * x1[2],
    );
    vectorCloseTo(turned, [0.0, -1.0, 0.0], "x_1 carried twice");
  });
});

describe("an operation and its inverse cancel", () => {
  // A 4_1 screw along x_3: a quarter turn and a quarter of c.
  const SCREW_TAU = [0.0, 0.0, A / 4.0];

  it("turns the other way and slides the other way", () => {
    const back = invertOperation(FOURFOLD_Z, SCREW_TAU);
    // The transpose of a quarter turn is the quarter turn the other way.
    for (let i = 0; i < 3; i++) {
      vectorCloseTo(back.matrix[i], [FOURFOLD_Z[0][i], FOURFOLD_Z[1][i], FOURFOLD_Z[2][i]],
        `row ${i}`);
    }
    // The turn is about the axis the screw slides along, so it leaves the
    // slide alone and only its sign changes. This is the part that a lookup of
    // the inverse in the factor group gets wrong: CASM stores that element's
    // translation inside the cell, as +3c/4.
    vectorCloseTo(back.translation, [0.0, 0.0, -A / 4.0], "slide back");
  });

  it("carries a glide's translation around with the turn", () => {
    // A translation across the turn, unlike a screw's along it, comes back
    // turned as well as negated, and not simply negated: the turn back carries
    // half of a onto minus half of b, and negating that gives plus half of b.
    const back = invertOperation(FOURFOLD_Z, [A / 2.0, 0.0, 0.0]);
    vectorCloseTo(back.translation, [0.0, A / 2.0, 0.0], "turned and negated");
  });

  it("leaves nothing behind when applied after the operation", () => {
    // What the view is counting on: the step back is the step forward undone,
    // so the atoms are where they set out from and the running translation is
    // zero -- not a whole cell, which is what the wrapped translation leaves.
    const back = invertOperation(FOURFOLD_Z, SCREW_TAU);
    const turned = composeRotations(back.matrix, FOURFOLD_Z);
    for (let i = 0; i < 3; i++) {
      vectorCloseTo(turned[i], IDENTITY[i], `row ${i}`);
    }
    const travelled = accumulateTranslation(SCREW_TAU, back.matrix, back.translation);
    vectorCloseTo(travelled, [0.0, 0.0, 0.0], "nothing carried");
  });

  it("is its own inverse for a half turn, but not for the slide", () => {
    // A 2_1 screw: the turn back is the same turn, which is why the two
    // buttons look alike -- but the slide back is the opposite of the slide.
    const back = invertOperation(TWOFOLD_Z, [0.0, 0.0, A / 2.0]);
    for (let i = 0; i < 3; i++) {
      vectorCloseTo(back.matrix[i], TWOFOLD_Z[i], `row ${i}`);
    }
    vectorCloseTo(back.translation, [0.0, 0.0, -A / 2.0], "slide back");
  });

  it("leaves an operation with no translation to its rotation alone", () => {
    const back = invertOperation(IDENTITY, [0.0, 0.0, 0.0]);
    for (let i = 0; i < 3; i++) {
      vectorCloseTo(back.matrix[i], IDENTITY[i], `row ${i}`);
    }
    vectorCloseTo(back.translation, [0.0, 0.0, 0.0], "no slide");
  });
});

describe("centering a cell on the origin", () => {
  it("takes half the diagonal, in whole cells", () => {
    // diag(2, 2, 2): the corner-to-corner diagonal is (2, 2, 2) cells.
    assert.deepEqual(
      centeringCellShift([
        [2, 0, 0],
        [0, 2, 0],
        [0, 0, 2],
      ]),
      [1, 1, 1],
    );
  });

  it("rounds an odd count down, which spreads the cells about the origin", () => {
    // Three cells along each vector. One cell of shift sits them at -1, 0, 1,
    // with the origin on the middle one; two would sit them at -2, -1, 0.
    assert.deepEqual(
      centeringCellShift([
        [3, 0, 0],
        [0, 3, 0],
        [0, 0, 3],
      ]),
      [1, 1, 1],
    );
  });

  it("leaves a single cell where it is, its origin on the origin", () => {
    // Half a cell is not a whole one, and a prim's basis site at the cell
    // origin is then exactly on the Cartesian origin -- the point the
    // operations turn about.
    assert.deepEqual(
      centeringCellShift([
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
      [0, 0, 0],
    );
  });

  it("sums the columns, which is what the diagonal is", () => {
    // The three supercell vectors are the columns, so the row sums are the
    // components of the diagonal.
    assert.deepEqual(
      centeringCellShift([
        [2, 2, 0],
        [0, 2, 0],
        [0, 0, 4],
      ]),
      [2, 1, 2],
    );
  });
});
