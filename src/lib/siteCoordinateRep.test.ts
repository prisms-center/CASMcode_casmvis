// Fixed cases for transforming `(b, i, j, k)` by a site coordinate rep, and
// for composing a run of them into one.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  applySiteRep,
  composeSiteReps,
  identitySiteRep,
  invertSiteRep,
} from "./siteCoordinateRep.ts";
import type {SiteCoordinateRepData} from "./primGeometry.ts";

// Two sublattices, a rep that swaps them, turns the cell indices by a
// 4-fold about c (a -> b, b -> -a), and carries sublattice 0 across a cell
// boundary along a it does not carry sublattice 1 across -- so applying it is
// only right if the translation used is the one for the sublattice the site
// started on.
const SWAP_AND_TURN: SiteCoordinateRepData = {
  sublattice_after: [1, 0],
  matrix_frac: [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  tau_frac: [
    [1, 0, 0],
    [0, 0, 0],
  ],
};

describe("applying a site coordinate rep", () => {
  it("leaves every site where it is under the identity", () => {
    const rep = identitySiteRep(2);
    assert.deepEqual(applySiteRep(rep, 0, [1, -2, 3]), {
      sublattice: 0,
      cell: [1, -2, 3],
    });
    assert.deepEqual(applySiteRep(rep, 1, [0, 0, 0]), {
      sublattice: 1,
      cell: [0, 0, 0],
    });
  });

  it("turns the cell indices and swaps the sublattice", () => {
    assert.deepEqual(applySiteRep(SWAP_AND_TURN, 0, [0, 0, 0]), {
      sublattice: 1,
      cell: [1, 0, 0],
    });
  });

  it("picks the translation by the sublattice the site started on", () => {
    // Sublattice 1 carries no translation; sublattice 0 does. The same cell
    // indices, from the two different sublattices, land in different cells.
    const fromB0 = applySiteRep(SWAP_AND_TURN, 0, [1, 0, 0]);
    const fromB1 = applySiteRep(SWAP_AND_TURN, 1, [1, 0, 0]);
    assert.deepEqual(fromB0.cell, [1, 1, 0]);
    assert.deepEqual(fromB1.cell, [0, 1, 0]);
  });
});

describe("composing site coordinate reps", () => {
  it("leaves a rep unchanged composed with the identity, either side", () => {
    const id = identitySiteRep(2);
    assert.deepEqual(composeSiteReps(id, SWAP_AND_TURN), SWAP_AND_TURN);
    assert.deepEqual(composeSiteReps(SWAP_AND_TURN, id), SWAP_AND_TURN);
  });

  it("agrees with applying the two reps one after the other", () => {
    // A second operation, distinct from the first: turns about a instead (b ->
    // c, c -> -b), swaps the sublattices back, and translates only sublattice
    // 1.
    const second: SiteCoordinateRepData = {
      sublattice_after: [1, 0],
      matrix_frac: [
        [1, 0, 0],
        [0, 0, -1],
        [0, 1, 0],
      ],
      tau_frac: [
        [0, 0, 0],
        [0, 0, 1],
      ],
    };
    const composed = composeSiteReps(second, SWAP_AND_TURN);

    for (const b0 of [0, 1]) {
      for (const cell of [
        [0, 0, 0],
        [2, -1, 3],
        [-4, 0, 1],
      ]) {
        const stepwise = applySiteRep(second, ...tupleOf(applySiteRep(SWAP_AND_TURN, b0, cell)));
        assert.deepEqual(applySiteRep(composed, b0, cell), stepwise);
      }
    }
  });

  it("composes three in a row the same way applying them in turn does", () => {
    const a = SWAP_AND_TURN;
    const b: SiteCoordinateRepData = {
      sublattice_after: [0, 1],
      matrix_frac: [
        [1, 0, 0],
        [0, -1, 0],
        [0, 0, -1],
      ],
      tau_frac: [
        [0, 1, 0],
        [-1, 0, 2],
      ],
    };
    const composed = composeSiteReps(b, composeSiteReps(a, a));

    for (const b0 of [0, 1]) {
      const cell = [3, -2, 1];
      const once = applySiteRep(a, b0, cell);
      const twice = applySiteRep(a, once.sublattice, once.cell);
      const stepwise = applySiteRep(b, twice.sublattice, twice.cell);
      assert.deepEqual(applySiteRep(composed, b0, cell), stepwise);
    }
  });
});

describe("inverting a site coordinate rep", () => {
  it("undoes what applying the rep did, for every sublattice", () => {
    const inverse = invertSiteRep(SWAP_AND_TURN);
    for (const b0 of [0, 1]) {
      for (const cell of [
        [0, 0, 0],
        [2, -1, 3],
        [-4, 0, 1],
      ]) {
        const after = applySiteRep(SWAP_AND_TURN, b0, cell);
        const back = applySiteRep(inverse, after.sublattice, after.cell);
        assert.deepEqual(back, {sublattice: b0, cell});
      }
    }
  });

  it("composes with the rep to the identity, on either side", () => {
    const inverse = invertSiteRep(SWAP_AND_TURN);
    const id = identitySiteRep(2);
    assert.deepEqual(composeSiteReps(inverse, SWAP_AND_TURN), id);
    assert.deepEqual(composeSiteReps(SWAP_AND_TURN, inverse), id);
  });

  it("is its own undo composed twice, for the identity", () => {
    assert.deepEqual(invertSiteRep(identitySiteRep(3)), identitySiteRep(3));
  });
});

function tupleOf(place: {
  sublattice: number;
  cell: [number, number, number];
}): [number, [number, number, number]] {
  return [place.sublattice, place.cell];
}
