// Fixed cases for what the Summary block says.
//
// The behaviour these pin down: every row the settings can reach is drawn
// whatever it says -- an identity included -- so that the block changes height
// for nothing but a change of prim, a volume is written as a ratio naming both
// cells, and a lattice row carries one reading per distinct value and never a
// right angle.
//
// The worked example throughout is the one in `Prim_viewer_design.md`: an FCC
// prim, its conventional cell, and that cell doubled along one vector.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  cellSymmetryReadings,
  formatEntry,
  LATTICE_POINT_GROUP_HOVER,
  countOpsLeavingLattice,
  countedSymmetry,
  latticeParameters,
  latticeValue,
  primSummary,
  summaryTransforms,
} from "./primSummary.ts";
import type {CellSymmetry, PrimSymmetry, SummaryCell} from "./primSummary.ts";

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

// The prim cell read against the conventional one: `U->S` when the supercell
// drawn is the prim's own cell and the unit cell holds four of it. Every entry
// is a half, and the volume is a quarter.
const PRIM_OF_CONVENTIONAL = [
  [0.0, 0.5, 0.5],
  [0.5, 0.0, 0.5],
  [0.5, 0.5, 0.0],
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
  const rows = (primToUnit: number[][], unitToSuper: number[][]) =>
    primSummary({
      latticeVectors: null,
      primToUnit,
      unitToSuper,
      symmetry: null,
    });

  it("names all three cells whatever they are", () => {
    // The prim drawn as itself: SUPER repeats PRIM and is drawn anyway. A row
    // that came and went with the settings would move the rail under the very
    // press that changed it.
    const summary = rows(IDENTITY, IDENTITY);
    assert.deepEqual(levels(summary.cells), [
      "PRIM LATTICE",
      "PRIM",
      "UNIT",
      "SUPER",
    ]);
    assert.deepEqual(levels(summary.transforms), ["P→U", "U→S", "P→S"]);
  });

  it("keeps the same rows once there is a supercell", () => {
    const summary = rows(CONVENTIONAL, times(2));
    assert.deepEqual(levels(summary.cells), levels(rows(IDENTITY, IDENTITY).cells));
    assert.deepEqual(levels(summary.transforms), ["P→U", "U→S", "P→S"]);
  });

  it("folds away the transformations and nothing else", () => {
    // Every row that names a cell stays: what those rows say as a matrix is
    // typed is the reading the block is watched for.
    const summary = rows(CONVENTIONAL, times(2));
    assert.deepEqual(
      summary.cells.filter((row) => row.always).map((row) => row.level),
      levels(summary.cells),
    );
  });

  it("writes an identity out rather than dropping it", () => {
    const transforms = summaryTransforms(CONVENTIONAL, IDENTITY);
    assert.deepEqual(transforms[1].matrix, IDENTITY);
    assert.equal(transforms[1].ratio, "1 unit / super");
  });

  it("reads the volumes as ratios naming both cells", () => {
    const {transforms} = rows(CONVENTIONAL, times(2));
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

  it("writes a supercell smaller than the cell it is read in as a fraction", () => {
    // The prim cell drawn against a conventional cell that holds four of it:
    // a quarter of a unit cell, and rounding it would say the supercell holds
    // a number of cells it does not.
    const {transforms} = rows(CONVENTIONAL, PRIM_OF_CONVENTIONAL);
    assert.equal(transforms[1].ratio, "1/4 unit / super");
    assert.equal(transforms[2].ratio, "1 prim / super");
  });

  it("counts a left-handed cell by its size, not its sign", () => {
    const T = [
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 2],
    ];
    assert.equal(summaryTransforms(T, IDENTITY)[2].ratio, "2 prim / super");
  });
});

describe("a number in a reading", () => {
  it("writes a whole number plainly", () => {
    assert.equal(formatEntry(2), "2");
    assert.equal(formatEntry(-1), "-1");
    assert.equal(formatEntry(0), "0");
  });

  it("writes a fraction as one", () => {
    assert.equal(formatEntry(0.5), "1/2");
    assert.equal(formatEntry(-0.75), "-3/4");
    assert.equal(formatEntry(1 / 3), "1/3");
  });

  it("falls back to a decimal for no simple fraction at all", () => {
    assert.equal(formatEntry(Math.PI), "3.142");
  });
});

describe("what a cell row says", () => {
  const spaceGroup: CellSymmetry = {
    spaceGroup: "Fm-3m",
    spaceGroupNumber: 225,
    pointGroup: "m-3m",
    ops: 48,
  };

  // The readings alone, which is what these cases are about; the hovers that
  // come with them have cases of their own below.
  const said = (symmetry: CellSymmetry | null, cell: SummaryCell = "super") => {
    const {value, aside} = cellSymmetryReadings(symmetry, cell);
    return {value, aside};
  };

  it("names the space group, with the point group beside it", () => {
    assert.deepEqual(said(spaceGroup), {value: "Fm-3m (225)", aside: "m-3m"});
  });

  it("falls back to the point group when the lookup fails", () => {
    assert.deepEqual(
      said({...spaceGroup, spaceGroup: null, spaceGroupNumber: null}),
      {value: "m-3m", aside: "48 ops"},
    );
  });

  it("falls back to a count when neither group has a name yet", () => {
    assert.deepEqual(
      said({
        spaceGroup: null,
        spaceGroupNumber: null,
        pointGroup: null,
        ops: 16,
      }),
      {value: "16 ops", aside: ""},
    );
  });

  it("says nothing at all before anything has answered", () => {
    assert.deepEqual(said(null), {value: "", aside: ""});
  });
});

// What the hovers pin down: a symbol names a *type*, so which group of this
// crystal it is about has to be said somewhere, and the readings slide between
// the two columns -- so the hovers have to slide with them.
describe("what a hover on a symbol says", () => {
  const spaceGroup: CellSymmetry = {
    spaceGroup: "I4/mmm",
    spaceGroupNumber: 139,
    pointGroup: "4/mmm",
    ops: 16,
  };

  it("names the factor group of the cell the row is about", () => {
    for (const [cell, name] of [
      ["prim", "prim factor group"],
      ["unit", "unit cell factor group"],
      ["super", "supercell factor group"],
    ] as const) {
      const readings = cellSymmetryReadings(spaceGroup, cell);
      assert.equal(readings.valueHover?.name, name);
      assert.equal(
        readings.asideHover?.name,
        name.replace("factor group", "crystal point group"),
      );
    }
  });

  // The PRIM row is the one that says what a factor group is, as it names its
  // own -- which is where the space group a symbol belongs to is accounted for,
  // and why no row carries a second line about the symbol.
  it("says what a factor group is where it says it at all", () => {
    const {valueHover} = cellSymmetryReadings(spaceGroup, "prim");
    assert.match(valueHover?.says ?? "", /infinite space group/);
    for (const cell of ["unit", "super"] as const) {
      assert.doesNotMatch(
        cellSymmetryReadings(spaceGroup, cell).valueHover?.says ?? "",
        /space group/,
      );
    }
  });

  it("hovers a count as the factor group it counts", () => {
    const counted = cellSymmetryReadings(
      {spaceGroup: null, spaceGroupNumber: null, pointGroup: null, ops: 16},
      "unit",
    );
    assert.equal(counted.value, "16 ops");
    assert.equal(counted.valueHover?.name, "unit cell factor group");
    assert.equal(counted.asideHover, null);
  });

  it("follows the point group when it moves into the value column", () => {
    const readings = cellSymmetryReadings(
      {...spaceGroup, spaceGroup: null, spaceGroupNumber: null},
      "super",
    );
    assert.equal(readings.valueHover?.name, "supercell crystal point group");
    // The count has taken the second column, and it counts the factor group.
    assert.equal(readings.aside, "16 ops");
    assert.equal(readings.asideHover?.name, "supercell factor group");
  });

  it("hovers nothing before anything has answered", () => {
    const readings = cellSymmetryReadings(null, "prim");
    assert.equal(readings.valueHover, null);
    assert.equal(readings.asideHover, null);
  });

  it("tells the lattice point group from the crystal point group", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry: {
        latticePointGroup: "m-3m",
        conventional: null,
        prim: {
          spaceGroup: "Fm-3m",
          spaceGroupNumber: 225,
          pointGroup: "m-3m",
          ops: 48,
        },
        unit: null,
        super: null,
      },
    });
    const [lattice, prim] = summary.cells;

    // The same three characters on two rows, about two different groups --
    // which is the whole reason these hovers are here.
    assert.equal(lattice.aside, "m-3m");
    assert.equal(prim.aside, "m-3m");
    assert.equal(lattice.asideHover, LATTICE_POINT_GROUP_HOVER);
    assert.equal(prim.asideHover?.name, "prim crystal point group");

    // The parameters beside it are not a group.
    assert.equal(lattice.valueHover, null);
  });

  it("hovers no point group the lattice has not named", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry: null,
    });
    assert.equal(summary.cells[0].aside, "");
    assert.equal(summary.cells[0].asideHover, null);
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

  it("counts it when the prim itself is what is drawn", () => {
    const summary = primSummary({
      latticeVectors: FCC_VECTORS,
      primToUnit: IDENTITY,
      unitToSuper: IDENTITY,
      symmetry,
    });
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
    assert.deepEqual(levels(summary.cells).slice(0, 3), [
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
    assert.deepEqual(levels(summary.cells).slice(0, 2), ["PRIM LATTICE", "PRIM"]);
    assert.ok(!levels(summary.cells).includes("CONV. LATTICE"));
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
    assert.deepEqual(
      summary.cells.map((row) => [row.level, row.value]),
      [
        ["PRIM LATTICE", latticeValue(latticeParameters(FCC_VECTORS))],
        ["PRIM", "48 ops"],
        ["UNIT", "48 ops"],
        ["SUPER", "48 ops"],
      ],
    );
    assert.equal(summary.ops, "48 in the supercell factor group");
  });
});
