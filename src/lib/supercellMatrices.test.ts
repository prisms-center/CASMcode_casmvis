// Fixed cases for the arithmetic behind the Supercell settings.
//
// The behaviour these pin down: the two matrices that are set give the third
// exactly, a `U->S` that is no whole number of unit cells is reported as the
// fraction it is rather than rounded, the cells outlined inside a supercell
// are its own count of them whatever shape it is, and narrowing a mode says so
// on the press rather than waiting to be typed into.
//
// The worked example throughout is the one in `Prim_viewer_design.md`: an FCC
// prim, its conventional cell, and that cell doubled along one vector.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  IDENTITY,
  cellVectorsOf,
  equalMatrix,
  isIntegerMatrix,
  matrixJson,
  modeOf,
  narrowedTo,
  primToSuperOf,
  turnedBy,
  unitCellTypeOf,
  unitToSuperOf,
  widenedTo,
  withEntry,
} from "./supercellMatrices.ts";

// `C = P T` for an FCC prim: each column of `T` is one conventional cubic
// vector counted in primitive ones.
const CONVENTIONAL_FCC = [
  [-1, 1, 1],
  [1, -1, 1],
  [1, 1, -1],
];

// The FCC prim's own vectors, as the payloads carry them -- one per row, for a
// cubic cell of side 1.
const FCC_PRIM = [
  [0.0, 0.5, 0.5],
  [0.5, 0.0, 0.5],
  [0.5, 0.5, 0.0],
];

function diagonal(a: number, b: number, c: number): number[][] {
  return [
    [a, 0, 0],
    [0, b, 0],
    [0, 0, c],
  ];
}

describe("primToSuperOf", () => {
  it("is the unit cell when nothing multiplies it", () => {
    assert.deepEqual(primToSuperOf(CONVENTIONAL_FCC, IDENTITY), CONVENTIONAL_FCC);
  });

  it("doubles a conventional cell along one vector", () => {
    // The design notes' worked example, and the matrix its Copy shows.
    assert.deepEqual(primToSuperOf(CONVENTIONAL_FCC, diagonal(2, 1, 1)), [
      [-2, 1, 1],
      [2, -1, 1],
      [2, 1, -1],
    ]);
  });

  it("is the multiplier itself when the unit cell is the prim", () => {
    assert.deepEqual(primToSuperOf(IDENTITY, diagonal(2, 2, 2)), diagonal(2, 2, 2));
  });
});

describe("unitToSuperOf", () => {
  it("undoes the product it comes from", () => {
    const primToSuper = primToSuperOf(CONVENTIONAL_FCC, diagonal(2, 1, 1));
    const unitToSuper = unitToSuperOf(CONVENTIONAL_FCC, primToSuper);
    assert.notEqual(unitToSuper, null);
    assert.ok(isIntegerMatrix(unitToSuper!));
    assert.ok(equalMatrix(unitToSuper!, diagonal(2, 1, 1)));
  });

  it("reads a supercell that is no whole number of unit cells", () => {
    // The conventional cell holds four prim cells, so the prim cell drawn
    // against it is a fraction of one along every vector -- true, and not an
    // integer.
    const unitToSuper = unitToSuperOf(CONVENTIONAL_FCC, IDENTITY);
    assert.notEqual(unitToSuper, null);
    assert.equal(isIntegerMatrix(unitToSuper!), false);
    assert.ok(
      equalMatrix(unitToSuper!, [
        [0.0, 0.5, 0.5],
        [0.5, 0.0, 0.5],
        [0.5, 0.5, 0.0],
      ]),
    );
  });

  it("gives exact halves", () => {
    const unitToSuper = unitToSuperOf(diagonal(2, 2, 2), IDENTITY);
    assert.ok(equalMatrix(unitToSuper!, diagonal(0.5, 0.5, 0.5)));
  });

  it("has no answer for a cell with no volume", () => {
    assert.equal(unitToSuperOf(diagonal(1, 1, 0), IDENTITY), null);
  });
});

describe("unitCellTypeOf", () => {
  it("meets the prim's own cell as primitive", () => {
    assert.equal(unitCellTypeOf(IDENTITY, CONVENTIONAL_FCC), "primitive");
  });

  it("meets the conventional cell as conventional", () => {
    assert.equal(unitCellTypeOf(CONVENTIONAL_FCC, CONVENTIONAL_FCC), "conventional");
  });

  it("meets anything else as the reader's own", () => {
    assert.equal(unitCellTypeOf(diagonal(2, 1, 1), CONVENTIONAL_FCC), "general");
  });

  it("has no conventional cell to meet for an uncentred lattice", () => {
    assert.equal(unitCellTypeOf(CONVENTIONAL_FCC, null), "general");
  });
});

describe("turnedBy", () => {
  // A four-fold about c, in the prim's own fractional coordinates.
  const FOUR_FOLD = [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ];

  it("leaves how many unit cells the supercell is alone", () => {
    const unitToSuper = diagonal(2, 1, 1);
    const primToSuper = primToSuperOf(CONVENTIONAL_FCC, unitToSuper);
    const turned = turnedBy(FOUR_FOLD, CONVENTIONAL_FCC);
    assert.ok(
      equalMatrix(
        unitToSuperOf(turned, turnedBy(FOUR_FOLD, primToSuper))!,
        unitToSuper,
      ),
    );
  });

  it("comes back to where it started after four turns", () => {
    let T: number[][] = CONVENTIONAL_FCC;
    for (const _ of [0, 1, 2, 3]) {
      T = turnedBy(FOUR_FOLD, T);
    }
    assert.deepEqual(T, CONVENTIONAL_FCC);
  });
});

describe("cellVectorsOf", () => {
  it("builds the conventional cubic cell of an FCC prim", () => {
    const vectors = cellVectorsOf(FCC_PRIM, CONVENTIONAL_FCC);
    assert.ok(equalMatrix(vectors, IDENTITY));
  });

  it("gives the prim's own vectors back for the identity", () => {
    assert.ok(equalMatrix(cellVectorsOf(FCC_PRIM, IDENTITY), FCC_PRIM));
  });
});

describe("narrowedTo", () => {
  const sheared = [
    [2, 1, 0],
    [0, 3, 0],
    [1, 0, 4],
  ];

  it("leaves every entry alone in 3x3", () => {
    assert.deepEqual(narrowedTo("full", sheared), sheared);
  });

  it("holds the off-diagonals at zero in diag", () => {
    assert.deepEqual(narrowedTo("diag", sheared), diagonal(2, 3, 4));
  });

  it("takes the first entry along all three vectors in x n", () => {
    assert.deepEqual(narrowedTo("scale", sheared), diagonal(2, 2, 2));
  });
});

describe("modeOf", () => {
  it("meets a repeat count in x n", () => {
    assert.equal(modeOf(diagonal(3, 3, 3)), "scale");
  });

  it("meets a diagonal that is not one count in diag", () => {
    assert.equal(modeOf(diagonal(2, 1, 1)), "diag");
  });

  it("meets anything else in 3x3", () => {
    assert.equal(modeOf(CONVENTIONAL_FCC), "full");
  });
});

describe("widenedTo", () => {
  it("widens for a matrix the mode cannot write", () => {
    assert.equal(widenedTo("scale", diagonal(2, 1, 1)), "diag");
    assert.equal(widenedTo("scale", CONVENTIONAL_FCC), "full");
    assert.equal(widenedTo("diag", CONVENTIONAL_FCC), "full");
  });

  it("never narrows", () => {
    assert.equal(widenedTo("full", diagonal(2, 2, 2)), "full");
    assert.equal(widenedTo("diag", diagonal(2, 2, 2)), "diag");
  });
});

describe("withEntry", () => {
  it("types all three diagonal entries in x n", () => {
    assert.deepEqual(withEntry("scale", IDENTITY, 0, 0, 3), diagonal(3, 3, 3));
  });

  it("types all three from any of them in x n", () => {
    assert.deepEqual(withEntry("scale", IDENTITY, 2, 2, 3), diagonal(3, 3, 3));
  });

  it("types one entry in diag", () => {
    assert.deepEqual(withEntry("diag", IDENTITY, 1, 1, 4), diagonal(1, 4, 1));
  });

  it("types an off-diagonal entry in 3x3", () => {
    assert.deepEqual(withEntry("full", IDENTITY, 0, 2, 1), [
      [1, 0, 1],
      [0, 1, 0],
      [0, 0, 1],
    ]);
  });
});

describe("matrixJson", () => {
  it("writes the rows as CASM takes them", () => {
    const primToSuper = primToSuperOf(CONVENTIONAL_FCC, diagonal(2, 1, 1));
    assert.equal(matrixJson(primToSuper), "[[-2, 1, 1], [2, -1, 1], [2, 1, -1]]");
  });
});
