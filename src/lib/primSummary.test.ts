// Fixed cases for what the Summary block says.
//
// The behaviour these pin down: a cell that is the same as the one before it
// is named once and not twice, the matrix that survives a collapse is the one
// spanning the outermost pair, a volume is written as a ratio naming both
// cells, and the lattice row carries only the parameters the Bravais system
// leaves free.
//
// The worked example throughout is the one in `Prim_viewer_design.md`: an FCC
// prim, its conventional cell, and that cell doubled along one vector.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  cellSymmetryReadings,
  countOpsLeavingLattice,
  countedSymmetry,
  latticeParameters,
  latticeValue,
  primSummary,
  summaryChain,
} from "./primSummary.ts";
import type {CellSymmetry, PrimSymmetry} from "./primSummary.ts";

const IDENTITY = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const CONVENTIONAL = [
  [-1, 1, 1],
  [1, -1, 1],
  [1, 1, -1],
];

const times = (n: number) => [
  [n, 0, 0],
  [0, n, 0],
  [0, 0, n],
];

// The primitive FCC cell of a lattice whose conventional parameter is 4 A:
// three face diagonals, each 2.828 A long, at 60 degrees to one another.
const FCC_VECTORS = [
  [0.0, 2.0, 2.0],
  [2.0, 0.0, 2.0],
  [2.0, 2.0, 0.0],
];

const levels = (rows: {level: string}[]) => rows.map((row) => row.level);

describe("the chain of cells", () => {
  it("names one cell when the prim is what is drawn", () => {
    const summary = primSummary({
      latticeVectors: null,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry: null,
    });
    assert.deepEqual(levels(summary.cells), ["PRIM LATTICE", "PRIM"]);
    assert.deepEqual(summary.transforms, []);
  });

  it("drops the unit cell when it is the prim", () => {
    // `Mult.` at 2 is the cell twice over along each of its own vectors,
    // which is eight of them and not two.
    const {cells, transforms} = summaryChain(IDENTITY, times(2));
    assert.deepEqual(cells, ["super"]);
    assert.deepEqual(levels(transforms), ["P→S"]);
    assert.equal(transforms[0].ratio, "8 prim / super");
  });

  it("drops the unit cell when the supercell is it", () => {
    // A 2x1x1 unit cell with `Mult.` at 1: the cell in the middle is one end
    // of the chain, so what is left is named for the outermost pair.
    const T = [
      [2, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    const {cells, transforms} = summaryChain(T, IDENTITY);
    assert.deepEqual(cells, ["super"]);
    assert.deepEqual(levels(transforms), ["P→S"]);
    assert.deepEqual(transforms[0].matrix, T);
    assert.equal(transforms[0].ratio, "2 prim / super");
  });

  it("draws all three transformations when the middle is in the middle", () => {
    const {cells, transforms} = summaryChain(CONVENTIONAL, times(2));
    assert.deepEqual(cells, ["unit", "super"]);
    assert.deepEqual(levels(transforms), ["P→U", "U→S", "P→S"]);
    assert.deepEqual(
      transforms.map((transform) => transform.ratio),
      ["4 prim / unit", "8 unit / super", "32 prim / super"],
    );
    assert.deepEqual(transforms[2].matrix, [
      [-2, 2, 2],
      [2, -2, 2],
      [2, 2, -2],
    ]);
  });

  it("counts a left-handed cell by its size, not its sign", () => {
    const T = [
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 2],
    ];
    const {transforms} = summaryChain(T, IDENTITY);
    assert.equal(transforms[0].ratio, "2 prim / super");
  });
});

describe("what a cell row says", () => {
  const spaceGroup: CellSymmetry = {
    spaceGroup: "Fm-3m",
    spaceGroupNumber: 225,
    pointGroup: "m-3m",
    ops: 48,
  };

  it("names the space group, with the point group beside it", () => {
    assert.deepEqual(cellSymmetryReadings(spaceGroup), {
      value: "Fm-3m (225)",
      aside: "m-3m",
    });
  });

  it("falls back to the point group when the lookup fails", () => {
    assert.deepEqual(
      cellSymmetryReadings({...spaceGroup, spaceGroup: null, spaceGroupNumber: null}),
      {value: "m-3m", aside: "48 ops"},
    );
  });

  it("falls back to a count when neither group has a name yet", () => {
    assert.deepEqual(
      cellSymmetryReadings({
        spaceGroup: null,
        spaceGroupNumber: null,
        pointGroup: null,
        ops: 16,
      }),
      {value: "16 ops", aside: ""},
    );
  });

  it("says nothing at all before anything has answered", () => {
    assert.deepEqual(cellSymmetryReadings(null), {value: "", aside: ""});
  });
});

describe("the OPS row", () => {
  const symmetry: PrimSymmetry = {
    latticePointGroup: "m-3m",
    conventional: null,
    prim: null,
    unit: null,
    super: {spaceGroup: null, spaceGroupNumber: null, pointGroup: null, ops: 16},
  };

  it("counts the supercell's factor group", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: CONVENTIONAL,
      unitToSuper: times(2),
      symmetry,
    });
    assert.equal(summary.ops, "16 in the supercell factor group");
  });

  it("still counts it when the supercell row has collapsed away", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry,
    });
    assert.deepEqual(levels(summary.cells), ["PRIM LATTICE", "PRIM"]);
    assert.equal(summary.ops, "16 in the supercell factor group");
  });

  it("says nothing while nothing has counted them", () => {
    assert.equal(
      primSummary({
        latticeVectors: null,
        primToUnit: IDENTITY,
        unitToSuper: IDENTITY,
        symmetry: null,
      }).ops,
      null,
    );
  });
});

describe("the lattice row", () => {
  it("reads the lengths and angles off the vectors", () => {
    const parameters = latticeParameters(FCC_VECTORS);
    assert.ok(Math.abs(parameters.a - Math.sqrt(8)) < 1e-12);
    assert.ok(Math.abs(parameters.b - Math.sqrt(8)) < 1e-12);
    assert.ok(Math.abs(parameters.c - Math.sqrt(8)) < 1e-12);
    for (const angle of [parameters.alpha, parameters.beta, parameters.gamma]) {
      assert.ok(Math.abs(angle - 60) < 1e-12);
    }
  });

  it("gives a right angle exactly, and does not write it", () => {
    // The arc cosine of a dot product a hair over one is not a number; the
    // clamp is what keeps this from reading NaN.
    const parameters = latticeParameters([
      [3, 0, 0],
      [0, 3, 0],
      [0, 0, 3],
    ]);
    assert.equal(parameters.alpha, 90);
    assert.equal(latticeValue(parameters), "a = 3.000");
  });

  it("writes one reading per distinct value", () => {
    assert.equal(
      latticeValue(
        latticeParameters([
          [3, 0, 0],
          [0, 3, 0],
          [0, 0, 5],
        ]),
      ),
      "a = 3.000, c = 5.000",
    );
    assert.equal(
      latticeValue(
        latticeParameters([
          [3, 0, 0],
          [0, 4, 0],
          [0, 0, 5],
        ]),
      ),
      "a = 3.000, b = 4.000, c = 5.000",
    );
  });

  it("writes the angles a cell is not square in", () => {
    // A hexagonal prim: the two right angles go, the 120 stays.
    assert.equal(
      latticeValue(
        latticeParameters([
          [3.19218907, 0.0, 0.0],
          [-1.59609453, 2.76451683, 0.0],
          [0.0, 0.0, 5.18401957],
        ]),
      ),
      "a = 3.192, c = 5.184, γ = 120.00°",
    );
  });

  it("writes the primitive cell of a centred lattice as it stands", () => {
    // Three face diagonals: one length and one angle, and no table of Bravais
    // systems would have offered the angle.
    assert.equal(latticeValue(latticeParameters(FCC_VECTORS)), "a = 2.828, α = 60.00°");
  });

  it("names no unit on a length, and names one on an angle", () => {
    // A CASM structure file's lattice vectors are numbers. Angstroms is what
    // the converters that write them use and not what the format requires, so
    // writing it here would put a claim on the reading that the prim never
    // made.
    //
    // The degree sign is a different thing and stays: the angle is computed
    // from those same numbers and could as well be given in radians, so the
    // sign says which was chosen rather than asserting anything about the file.
    const value = latticeValue(latticeParameters(FCC_VECTORS));
    assert.ok(!value.includes("Å"), value);
    assert.ok(value.includes("°"), value);
  });

  it("names the axis a monoclinic cell is actually unique in", () => {
    // Unique axis a, which no standard setting has: `α` is written and `b`
    // and `c` stand apart, where a table keyed on "monoclinic" would have
    // written `β` and said nothing true.
    assert.equal(
      latticeValue(
        latticeParameters([
          [3, 0, 0],
          [0, 4, 0],
          [0, 1, 5],
        ]),
      ),
      "a = 3.000, b = 4.000, c = 5.099, α = 78.69°",
    );
  });

  it("says nothing before the prim has arrived", () => {
    assert.equal(latticeValue(null), "");
  });
});

describe("the conventional cell", () => {
  // The conventional cell of the FCC prim above: a cube of side 4, in the
  // prim's own orientation.
  const conventional = {
    latticeVectors: [
      [4, 0, 0],
      [0, 4, 0],
      [0, 0, 4],
    ],
  };

  const symmetry: PrimSymmetry = {
    latticePointGroup: "m-3m",
    conventional,
    prim: null,
    unit: null,
    super: null,
  };

  it("is a row of its own, under the prim's", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry,
    });
    assert.deepEqual(levels(summary.cells), [
      "PRIM LATTICE",
      "CONV. LATTICE",
      "PRIM",
    ]);
    assert.equal(summary.cells[0].value, "a = 2.828, α = 60.00°");
    assert.equal(summary.cells[0].aside, "m-3m");
    assert.equal(summary.cells[1].value, "a = 4.000");
    // The point group belongs to the lattice, which is one lattice however
    // many cells of it are written.
    assert.equal(summary.cells[1].aside, "");
  });

  it("is not drawn for a lattice that has none of its own", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry: {...symmetry, conventional: null},
    });
    assert.deepEqual(levels(summary.cells), ["PRIM LATTICE", "PRIM"]);
  });
});

// The point group of a simple cubic lattice, in that lattice's own fractional
// coordinates: every signed permutation of the three axes, which is what
// `site_rep.matrix_frac` carries for a prim on such a lattice. Written out
// rather than quoted from a payload so that the test says where the 48 come
// from.
function cubicOperations(): number[][][] {
  const permutations = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];
  const operations: number[][][] = [];
  for (const permutation of permutations) {
    for (let signs = 0; signs < 8; signs++) {
      operations.push(
        [0, 1, 2].map((i) =>
          [0, 1, 2].map((j) =>
            j === permutation[i] ? ((signs >> i) & 1 ? -1 : 1) : 0,
          ),
        ),
      );
    }
  }
  return operations;
}

describe("counting the operations a cell keeps", () => {
  const operations = cubicOperations();

  it("keeps every operation of the lattice itself", () => {
    assert.equal(operations.length, 48);
    assert.equal(countOpsLeavingLattice(operations, IDENTITY), 48);
  });

  it("keeps them all for a cell that is the lattice scaled", () => {
    // A cubic block of a cubic lattice is cubic: `n I` is the worst case for
    // building a supercell and the easiest for this test.
    assert.equal(countOpsLeavingLattice(operations, times(2)), 48);
  });

  it("keeps the tetragonal sixteen when one axis is doubled", () => {
    assert.equal(
      countOpsLeavingLattice(operations, [
        [2, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ]),
      16,
    );
    assert.equal(
      countOpsLeavingLattice(operations, [
        [2, 0, 0],
        [0, 2, 0],
        [0, 0, 1],
      ]),
      16,
    );
  });

  it("counts a cell that is not diagonal by the same test", () => {
    // The body-centred tetragonal cell a rotation of 45 degrees about z
    // gives: a diagonal would say nothing about it, and the test never asks
    // for one.
    assert.equal(
      countOpsLeavingLattice(operations, [
        [1, 1, 0],
        [-1, 1, 0],
        [0, 0, 1],
      ]),
      16,
    );
  });

  it("keeps only the orthorhombic eight when all three axes differ", () => {
    assert.equal(
      countOpsLeavingLattice(operations, [
        [3, 0, 0],
        [0, 2, 0],
        [0, 0, 1],
      ]),
      8,
    );
  });

  it("counts nothing for a matrix that is no supercell at all", () => {
    assert.equal(
      countOpsLeavingLattice(operations, [
        [1, 0, 0],
        [1, 0, 0],
        [0, 0, 1],
      ]),
      0,
    );
  });
});

describe("what the counts alone say", () => {
  const operations = cubicOperations();

  it("counts each cell in the chain, and names none of them", () => {
    const symmetry = countedSymmetry(
      operations,
      [
        [2, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      times(2),
    );
    assert.equal(symmetry.prim?.ops, 48);
    assert.equal(symmetry.unit?.ops, 16);
    // The supercell is `diag(4, 2, 2)`, tetragonal along the same axis.
    assert.equal(symmetry.super?.ops, 16);
    assert.equal(symmetry.prim?.spaceGroup, null);
    assert.equal(symmetry.latticePointGroup, null);
  });

  it("reads onto the rows as counts until something names them", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: times(2),
      symmetry: countedSymmetry(operations, IDENTITY, times(2)),
    });
    assert.deepEqual(summary.cells, [
      {
        level: "PRIM LATTICE",
        value: latticeValue(latticeParameters(FCC_VECTORS)),
        aside: "",
      },
      {level: "PRIM", value: "48 ops", aside: ""},
      {level: "SUPER", value: "48 ops", aside: ""},
    ]);
    assert.equal(summary.ops, "48 in the supercell factor group");
  });
});
