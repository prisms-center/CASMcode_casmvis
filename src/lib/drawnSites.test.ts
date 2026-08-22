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
    // Sublattice-major, `b * n_unitcells + c`: the whole of basis site 0 over
    // both cells, then the whole of basis site 1. All four are checked, since
    // the order is the thing being pinned as much as the arithmetic.
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS);
    assert.equal(drawn.length, 4);
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, 0], "site 0, cell 0");
    vectorCloseTo(drawn[1].coordinate_cart, [A, 0, 0], "site 0, cell 1");
    vectorCloseTo(
      drawn[2].coordinate_cart,
      [A / 2, A / 2, A / 2],
      "site 1, cell 0",
    );
    vectorCloseTo(
      drawn[3].coordinate_cart,
      [A + A / 2, A / 2, A / 2],
      "site 1, cell 1",
    );
    assert.deepEqual(
      drawn.map((d) => d.site.sublattice),
      [0, 0, 1, 1],
    );
  });
});

describe("siteTransform carries the atoms, all of it", () => {
  it("translates them", () => {
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, {
      matrix: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [0.0, 0.0, A],
    });
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, A], "carried by c");
    // Basis site 0 of the cell along a, which is entry 1 in sublattice-major
    // order.
    vectorCloseTo(drawn[1].coordinate_cart, [A, 0, A], "carried by c");
  });

  it("turns them about the origin, then translates", () => {
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, {
      matrix: FOURFOLD_Z,
      translation: [0.0, 0.0, 0.0],
    });
    // The cell along x_1 is carried onto x_2 -- basis site 0 of it, entry 1.
    vectorCloseTo(drawn[1].coordinate_cart, [0, A, 0], "quarter turn");
  });

  it("moves the block exactly once, whatever the lattice does", () => {
    // What the drawing does when a screw's translation has come round to a
    // whole cell. The atoms are carried by it here and nowhere else: there is
    // no second place for a whole-cell shift to be applied, which is what put
    // the catch-up jump on them twice before -- once with the cells and once
    // with the translation that moved the cells.
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, null, {
      matrix: [
        [1, 0, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      translation: [0.0, 0.0, A],
    });
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, A], "one cell along c");
  });
});

describe("the images that close the cells", () => {
  // The server says which they are; what is checked here is that they are
  // placed as sites are and carried as sites are, which is the whole of what
  // this module does with them.
  const CORNER_IMAGES = {
    sublattices: [0, 0],
    latticePoints: [
      [1, 0, 0],
      [0, 1, 0],
    ],
  };

  it("draws them after the sites, in the same way", () => {
    const drawn = makeDrawnSites(GEOMETRY, [[0, 0, 0]], null, undefined, CORNER_IMAGES);
    assert.equal(drawn.length, 4);
    vectorCloseTo(drawn[2].coordinate_cart, [A, 0, 0], "image along a");
    vectorCloseTo(drawn[3].coordinate_cart, [0, A, 0], "image along b");
    // An image is of a basis site, and it is that site it is drawn as.
    assert.equal(drawn[2].site.sublattice, 0);
  });

  it("carries them with the atoms they belong to", () => {
    const drawn = makeDrawnSites(
      GEOMETRY,
      [[0, 0, 0]],
      null,
      {matrix: FOURFOLD_Z, translation: [0.0, 0.0, A / 2]},
      CORNER_IMAGES,
    );
    // The quarter turn takes the image along a onto b, and the screw's half
    // cell carries it up c -- the same operation the sites got, applied in the
    // same breath.
    vectorCloseTo(drawn[2].coordinate_cart, [0, A, A / 2], "image carried");
  });
});

describe("a translation per site", () => {
  it("gives each basis site its own cell", () => {
    // Sublattice-major, `b * n_unitcells + c`: entries 0 and 1 are basis site
    // 0 in each cell, entries 2 and 3 basis site 1. Here basis site 1 of the
    // *first* cell -- entry 2 -- has been wrapped a cell along x_1, which is
    // what a per-site list is for: the rest of its cell did not move with it.
    const perSite = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 0, 0],
      [1, 0, 0],
    ];
    const drawn = makeDrawnSites(GEOMETRY, TWO_CELLS, perSite);
    assert.equal(drawn.length, 4);
    vectorCloseTo(drawn[0].coordinate_cart, [0, 0, 0], "site 0, cell 0");
    vectorCloseTo(
      drawn[2].coordinate_cart,
      [A + A / 2, A / 2, A / 2],
      "site 1, cell 0, wrapped along a",
    );
    assert.deepEqual(
      drawn.map((d) => d.site.sublattice),
      [0, 0, 1, 1],
    );
  });
});

// Two projects' answers can meet for one render: the page keeps its component
// across a change of prim, so the new basis can be in hand before the new
// supercell is. An image of a sublattice the new basis does not have is what
// used to end the session -- it threw inside a `useMemo`, and with no error
// boundary above it react took the whole page down and left it blank.
describe("a sublattice the basis does not have", () => {
  it("is skipped rather than thrown on", () => {
    const twoSites = {
      ...GEOMETRY,
      sites: GEOMETRY.sites.slice(0, 1),
    };
    const ghosts = {
      sublattices: [0, 7],
      latticePoints: [
        [0, 0, 0],
        [1, 0, 0],
      ],
    };
    const drawn = makeDrawnSites(twoSites, [[0, 0, 0]], null, undefined, ghosts);
    // The one image it could place, and the site of the cell itself.
    assert.equal(drawn.length, 2);
    assert.ok(drawn.every((atom) => atom.site !== undefined));
  });
});
