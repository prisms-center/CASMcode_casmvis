// Fixed cases for where the atoms of a drawn block are placed.
//
// This is the arithmetic that decides what is on screen, and it has been got
// wrong twice in ways that only showed as a jump: once by moving the atoms
// with the cells *and* with the translation that put the cells there, and once
// by translating a set the server had already wrapped. What the tests here
// pin down is the split of duties -- `cellShift` says which cells are drawn
// and nothing more, `siteTransform` places the atoms and does all of it.
//
// A cubic lattice with a = 4, so a fractional coordinate and a Cartesian one
// differ only by that factor.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {PrimGeometryData} from "./primGeometry.ts";
import {makeDrawnSites} from "./drawnSites.ts";

const A = 4.0;

// Two basis sites: one on the cell origin, one at the body centre, so that a
// site off the corner can be told from one on it.
const GEOMETRY = {
  proj_id: "test",
  lattice_vectors: [
    [A, 0.0, 0.0],
    [0.0, A, 0.0],
    [0.0, 0.0, A],
  ],
  sites: [
    {sublattice: 0, coordinate_cart: [0.0, 0.0, 0.0]},
    {sublattice: 1, coordinate_cart: [A / 2.0, A / 2.0, A / 2.0]},
  ],
  species: {},
} as unknown as PrimGeometryData;

// A quarter turn about x_3, as rows.
const FOURFOLD_Z = [
  [0.0, -1.0, 0.0],
  [1.0, 0.0, 0.0],
  [0.0, 0.0, 1.0],
];

const TOLERANCE = 1e-9;

function vectorCloseTo(actual: number[], expected: number[], what: string): void {
  for (let i = 0; i < expected.length; i++) {
    assert.ok(
      Math.abs(actual[i] - expected[i]) < TOLERANCE,
      `${what}[${i}]: expected ${expected[i]}, got ${actual[i]}`,
    );
  }
}

// One cell at the origin and one along x_1.
const TWO_CELLS = [
  [0, 0, 0],
  [1, 0, 0],
];

describe("a block with nothing applied to it", () => {
  it("puts each site where the lattice points say", () => {
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS);
    assert.equal(drawn.length, 4);
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, 0], "cell 0, site 0");
    vectorCloseTo(
      drawn[1].coordinate_cart,
      [A / 2, A / 2, A / 2],
      "cell 0, site 1",
    );
    vectorCloseTo(drawn[2].coordinate_cart, [A, 0, 0], "cell 1, site 0");
  });
});

describe("cellShift says which cells are drawn, and does not place atoms", () => {
  it("leaves every position alone", () => {
    // This is the bug that put the catch-up jump on the atoms as well as the
    // cells: `cellShift` moved them here, and `siteTransform` moved them
    // again by the same whole cells.
    const plain = makeDrawnSites(GEOMETRY, TWO_CELLS);
    const shifted = makeDrawnSites(GEOMETRY, TWO_CELLS, null, [1, 0, 0]);
    for (let i = 0; i < plain.length; i++) {
      vectorCloseTo(
        shifted[i].coordinate_cart,
        plain[i].coordinate_cart,
        `site ${i} moved by cellShift`,
      );
    }
  });

  it("reports each site in the cell the shift names", () => {
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, [1, 0, 0]);
    assert.deepEqual(drawn[0].image, [-1, 0, 0]);
    assert.deepEqual(drawn[2].image, [0, 0, 0]);
  });
});

describe("siteTransform carries the atoms, all of it", () => {
  it("translates them", () => {
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, [0, 0, 0], {
      matrix: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [0.0, 0.0, A],
    });
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, A], "carried by c");
    vectorCloseTo(drawn[2].coordinate_cart, [A, 0, A], "carried by c");
  });

  it("turns them about the origin, then translates", () => {
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, [0, 0, 0], {
      matrix: FOURFOLD_Z,
      translation: [0.0, 0.0, 0.0],
    });
    // The cell along x_1 is carried onto x_2.
    vectorCloseTo(drawn[2].coordinate_cart, [0, A, 0], "quarter turn");
  });

  it("carries the whole cells too, so the block moves exactly once", () => {
    // What the drawing does when a screw's translation has come round to a
    // whole cell: the lattice takes it up, so `cellShift` names it, and the
    // atoms are carried by the same amount through `siteTransform` -- once
    // between them, not twice.
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, [0, 0, -1], {
      matrix: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [0.0, 0.0, A],
    });
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, A], "one cell along c");
    // And the site is reported in the cell the lattice moved to.
    assert.deepEqual(drawn[0].image, [0, 0, 1]);
  });
});

describe("a translation per site", () => {
  it("gives each basis site its own cell", () => {
    // Cell-major, basis-minor: entry `c * n_basis + b`. Here site 1 of the
    // first cell has been wrapped a cell along x_1.
    const perSite = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 0],
      [1, 0, 0],
    ];
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, perSite);
    assert.equal(drawn.length, 4);
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, 0], "cell 0, site 0");
    vectorCloseTo(
      drawn[1].coordinate_cart,
      [A + A / 2, A / 2, A / 2],
      "cell 0, site 1 wrapped along a",
    );
  });
});
