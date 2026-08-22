// What the rotate presses under the drawing turn about.
//
// Five bases, of which two need no cell and three are the lattices the view
// has fetched or been typed. What is checked here is that a basis reads as the
// three directions it names, and that one whose cell is not there says so
// rather than handing back something to turn about anyway.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {ViewAxes} from "./viewAxes.ts";
import {
  ROTATION_BASES,
  ROTATION_BASIS_AXIS_LABELS,
  ROTATION_BASIS_LABELS,
  ROTATION_BASIS_SAID,
  rotationBasisAxes,
  rotationBasisReady,
} from "./rotationBasis.ts";

// A camera that is not square with the world, so that the view's own axes
// cannot be mistaken for the Cartesian ones.
const VIEW: ViewAxes = {
  b1: [1, 0, 0],
  b2: [0, 0, 1],
  b3: [0, -1, 0],
};

const PRIM = [
  [3, 0, 0],
  [0, 3, 0],
  [0, 0, 5],
];

const UNIT = [
  [3, 3, 0],
  [-3, 3, 0],
  [0, 0, 5],
];

const SUPER = [
  [6, 6, 0],
  [-6, 6, 0],
  [0, 0, 10],
];

const ALL = {prim: PRIM, unit: UNIT, supercell: SUPER};

describe("what the view is turned about", () => {
  it("names three axes and a word for each basis it offers", () => {
    for (const basis of ROTATION_BASES) {
      assert.equal(ROTATION_BASIS_AXIS_LABELS[basis].length, 3);
      assert.ok(ROTATION_BASIS_LABELS[basis].length > 0);
      assert.ok(ROTATION_BASIS_SAID[basis].length > 0);
    }
  });

  it("gives the view its own axes, as the camera has them now", () => {
    assert.deepEqual(rotationBasisAxes("view", ALL, VIEW), [
      VIEW.b1,
      VIEW.b2,
      VIEW.b3,
    ]);
  });

  it("gives the Cartesian axes whether or not a cell has arrived", () => {
    const expected = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    assert.deepEqual(rotationBasisAxes("cart", ALL, VIEW), expected);
    assert.deepEqual(rotationBasisAxes("cart", {}, VIEW), expected);
  });

  it("gives a lattice its vectors, row by row", () => {
    assert.deepEqual(rotationBasisAxes("prim", ALL, VIEW), PRIM);
    assert.deepEqual(rotationBasisAxes("unit", ALL, VIEW), UNIT);
    assert.deepEqual(rotationBasisAxes("supercell", ALL, VIEW), SUPER);
  });

  it("copies the vectors rather than handing back the caller's rows", () => {
    const axes = rotationBasisAxes("prim", ALL, VIEW)!;
    axes[0][0] = 99;
    assert.equal(PRIM[0][0], 3);
  });

  it("has nothing to turn about for a cell that has not arrived", () => {
    assert.equal(rotationBasisAxes("unit", {prim: PRIM}, VIEW), null);
    assert.equal(rotationBasisAxes("supercell", {prim: PRIM}, VIEW), null);
    assert.equal(rotationBasisReady("unit", {prim: PRIM}), false);
    assert.equal(rotationBasisReady("prim", {prim: PRIM}), true);
  });

  it("has nothing to turn about for a cell that is flat or half typed", () => {
    // A supercell being typed passes through matrices whose vectors are not
    // three directions: a row of zeros, a row that is not there at all.
    const flat = [
      [3, 0, 0],
      [0, 0, 0],
      [0, 0, 5],
    ];
    assert.equal(rotationBasisAxes("supercell", {supercell: flat}, VIEW), null);
    assert.equal(
      rotationBasisAxes("supercell", {supercell: [[3, 0, 0]]}, VIEW),
      null,
    );
    assert.equal(
      rotationBasisAxes(
        "supercell",
        {supercell: [[Number.NaN, 0, 0], [0, 3, 0], [0, 0, 5]]},
        VIEW,
      ),
      null,
    );
  });

  it("can always turn about the view's own axes", () => {
    assert.equal(rotationBasisReady("view", {}), true);
    assert.equal(rotationBasisReady("cart", {}), true);
  });
});
