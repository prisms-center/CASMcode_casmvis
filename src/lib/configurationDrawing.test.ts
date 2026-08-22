// Fixed cases for reading a configuration onto a drawn block.
//
// Two things here are easy to get wrong and show only as a wrong color on
// screen, which no amount of looking at the drawing settles: which entry of
// the occupation a site takes its occupant from, and which site a *periodic
// image* takes its occupant from. The second needs the image's lattice point
// carried back inside the supercell, and a sheared supercell is where an
// off-by-one in that stops being invisible.
//
// A cubic lattice with a = 4, as `drawnSites.test.ts` uses, so a fractional
// coordinate and a Cartesian one differ only by that factor.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {PrimGeometryData} from "./primGeometry.ts";
import {makeConfigurationDrawing} from "./configurationDrawing.ts";
import {makeDrawnSites} from "./drawnSites.ts";
import type {PrimOccupant} from "./primOccupants.ts";

const A = 4.0;

// One basis site allowing two occupants, so an occupation of 0 and 1 is the
// whole of what a configuration says.
const GEOMETRY = {
  proj_id: "test",
  lattice_vectors: [
    [A, 0.0, 0.0],
    [0.0, A, 0.0],
    [0.0, 0.0, A],
  ],
  sites: [
    {
      sublattice: 0,
      coordinate_cart: [0.0, 0.0, 0.0],
      occ_dof: ["Mg", "Cd"],
      site_name: "s1",
    },
  ],
  species: {},
} as unknown as PrimGeometryData;

const ATOMIC: Record<string, PrimOccupant> = {
  Mg: {
    name: "Mg",
    chemical_name: "Mg",
    is_atomic: true,
    atoms: [{name: "Mg", coordinate_cart: [0, 0, 0]}],
  },
  Cd: {
    name: "Cd",
    chemical_name: "Cd",
    is_atomic: true,
    atoms: [{name: "Cd", coordinate_cart: [0, 0, 0]}],
  },
};

const ATOM_PARAMS = {
  Mg: {color: "#111111", radius: 1.0},
  Cd: {color: "#222222", radius: 2.0},
};

function drawingFor(
  occupation: number[],
  latticePoints: number[][],
  T: number[][],
  overrides: Partial<Parameters<typeof makeConfigurationDrawing>[0]> = {},
) {
  return makeConfigurationDrawing({
    geometry: GEOMETRY,
    occupants: ATOMIC,
    atomParams: ATOM_PARAMS,
    occupation,
    configLatticePoints: latticePoints,
    configTransformation: T,
    showVacancies: true,
    highlight: null,
    fallbackColor: "#999999",
    fallbackRadius: 1.0,
    ...overrides,
  });
}

// A 1x1x2 supercell: two cells stacked along c.
const TWO_ALONG_C = {
  T: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 2],
  ],
  points: [
    [0, 0, 0],
    [0, 0, 1],
  ],
};

describe("reading the occupation onto the block", () => {
  it("gives each cell the occupant its own entry names", () => {
    // Mg in the first cell, Cd in the second.
    const drawing = drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T);
    const drawn = makeDrawnSites(
      GEOMETRY,
      TWO_ALONG_C.points,
      null,
      undefined,
      null,
      drawing.expansion,
    );

    assert.equal(drawn.length, 2);
    assert.equal(drawn[0].occupant, "Mg");
    assert.equal(drawn[1].occupant, "Cd");
    assert.equal(drawing.table[drawn[0].drawIndex].color, "#111111");
    assert.equal(drawing.table[drawn[1].drawIndex].color, "#222222");
  });

  it("names only the occupants that appear", () => {
    assert.deepEqual(
      drawingFor([0, 0], TWO_ALONG_C.points, TWO_ALONG_C.T).drawnOccupants,
      ["Mg"],
    );
    assert.deepEqual(
      drawingFor([1, 0], TWO_ALONG_C.points, TWO_ALONG_C.T).drawnOccupants,
      ["Cd", "Mg"],
    );
  });
});

describe("a periodic image", () => {
  it("takes the occupant of the site it is an image of", () => {
    // Mg at (0,0,0) and Cd at (0,0,1). The image at (0,0,2) closes the block
    // and is the same site as (0,0,0), so it must be drawn Mg.
    const drawing = drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T);
    const drawn = makeDrawnSites(
      GEOMETRY,
      TWO_ALONG_C.points,
      null,
      undefined,
      {sublattices: [0], latticePoints: [[0, 0, 2]]},
      drawing.expansion,
    );

    assert.equal(drawn.length, 3);
    const image = drawn[2];
    assert.equal(image.isGhost, true);
    assert.equal(image.occupant, "Mg");
  });

  it("wraps back through a sheared supercell", () => {
    // The superlattice vectors are the *columns* of T in prim coordinates --
    // (2, 0, -1), (0, 1, 0), (0, 0, 1) -- even though the payload writes the
    // matrix out row by row.
    //
    // This is the case that tells the convention from its transpose. Both
    // agree for every diagonal matrix, so only a sheared cell like this one
    // catches the mistake: with the rows taken for the vectors, the second
    // image below lands on (1, 0, -1), which is no cell of the supercell at
    // all, and the site quietly draws nothing.
    const T = [
      [2, 0, 0],
      [0, 1, 0],
      [-1, 0, 1],
    ];
    const points = [
      [0, 0, 0],
      [1, 0, 0],
    ];
    // Mg at (0,0,0), Cd at (1,0,0).
    const drawing = drawingFor([0, 1], points, T);
    const drawn = makeDrawnSites(
      GEOMETRY,
      points,
      null,
      undefined,
      // (0,0,1) is the third superlattice vector off (0,0,0), so it is an
      // image of that cell. (3,0,-1) is (1,0,0) plus the first, so it is an
      // image of the cell holding Cd.
      {sublattices: [0, 0], latticePoints: [[0, 0, 1], [3, 0, -1]]},
      drawing.expansion,
    );

    assert.equal(drawn.length, 4);
    assert.equal(drawn[2].isGhost, true);
    assert.equal(drawn[2].occupant, "Mg");
    assert.equal(drawn[3].isGhost, true);
    assert.equal(drawn[3].occupant, "Cd");
  });

  it("wraps the per-site lattice points of a real supercell", () => {
    // MgCd_o's SCEL4_1_2_2_0_0_0, with the sites brought inside the
    // parallelepiped, exactly as the server describes it. Asking for that
    // placement gives each site a lattice point of its own, and two of these
    // eight -- (0,1,0) and (0,1,1) -- lie outside the four cells the supercell
    // is made of, so they only resolve by wrapping.
    //
    // This is the case that was actually wrong: those two drew nothing, and
    // the bar above the drawing read "6 sites" where the supercell has eight.
    const T = [
      [1, 1, 0],
      [0, 2, 0],
      [0, 0, 2],
    ];
    const cells = [
      [0, 0, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 1, 1],
    ];
    // Sublattice-major, as the server sends them: basis site 0 over the four
    // cells, then basis site 1. The two whose points fall outside the cells --
    // (0,1,0) and (0,1,1), both of basis site 1 -- are the ones that only
    // resolve by wrapping.
    const sitePoints = [
      [0, 0, 0],
      [1, 1, 0],
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0, 1, 1],
    ];

    // One occupant per cell of the configuration, all different so that a site
    // landing on the wrong cell is visible as the wrong occupant.
    const TWO_SITE = {
      ...GEOMETRY,
      sites: [
        {sublattice: 0, coordinate_cart: [0, 0, 0], occ_dof: ["Mg", "Cd"], site_name: "s1"},
        {sublattice: 1, coordinate_cart: [0, 0, 2], occ_dof: ["Mg", "Cd"], site_name: "s1"},
      ],
    } as unknown as PrimGeometryData;

    const drawing = makeConfigurationDrawing({
      geometry: TWO_SITE,
      occupants: ATOMIC,
      atomParams: ATOM_PARAMS,
      // Sublattice-major over the four cells -- entry `b * n_unitcells + c`,
      // which is CASM's own linear site index. Cd only on basis site 1 of the
      // cell at (1,1,0), which is cell 1 of four: entry 1 * 4 + 1 = 5.
      occupation: [0, 0, 0, 0, 0, 1, 0, 0],
      configLatticePoints: cells,
      configTransformation: T,
      showVacancies: true,
      highlight: null,
      fallbackColor: "#999999",
      fallbackRadius: 1.0,
    });

    const drawn = makeDrawnSites(TWO_SITE, cells, sitePoints, undefined, null, drawing.expansion);

    // Every one of the eight is drawn. Nothing silently vanishes.
    assert.equal(drawn.length, 8);
    // And the one Cd is on the site that holds it: entry 5, which is basis
    // site 1 of the cell at (1,1,0) -- the second of the four cells, under the
    // second sublattice, so `1 * 4 + 1`.
    assert.deepEqual(
      drawn.map((d) => d.occupant),
      ["Mg", "Mg", "Mg", "Mg", "Mg", "Cd", "Mg", "Mg"],
    );
  });
});

describe("the order the occupation is indexed in", () => {
  // The one case that tells the convention from its transpose.
  //
  // Everything per-site is sublattice-major now -- CASM's own linear site
  // index, `b * n_unitcells + c` -- the occupation, the server's site lattice
  // points, and the order `makeDrawnSites` walks the block in alike. What this
  // pins is that the *reading* follows: it is still possible to draw in one
  // order and index the occupation in the other, and that mistake is what put
  // the right occupants on the wrong sites once.
  //
  // The two agree whenever the prim has one sublattice or the cell has one
  // unit cell, which is every other fixture in this file, so only a case with
  // two of each catches it.
  //
  // What reading it the wrong way looked like: nothing. The mistake is a
  // permutation of the sites, so the composition is untouched and the drawing
  // stays a plausible ordering of the right formula -- it simply is not the
  // configuration that was asked for.
  const TWO_SITE = {
    proj_id: "test",
    lattice_vectors: [
      [A, 0.0, 0.0],
      [0.0, A, 0.0],
      [0.0, 0.0, A],
    ],
    sites: [
      {sublattice: 0, coordinate_cart: [0, 0, 0], occ_dof: ["Mg", "Cd"], site_name: "s1"},
      {sublattice: 1, coordinate_cart: [0, 0, 2], occ_dof: ["Mg", "Cd"], site_name: "s1"},
    ],
    species: {},
  } as unknown as PrimGeometryData;

  it("reads sublattice-major, not cell-major", () => {
    // Two sublattices over two cells along c. Cd on sublattice 0 of cell
    // (0,0,1) alone: entry `0 * 2 + 1` = 1.
    //
    // Read cell-major that same entry would be `1 * 2 + 0`, which is
    // sublattice 1 of cell (0,0,0) -- a different site, and one drawn in a
    // different place, so the two readings are told apart by the drawing.
    const drawing = makeConfigurationDrawing({
      geometry: TWO_SITE,
      occupants: ATOMIC,
      atomParams: ATOM_PARAMS,
      occupation: [0, 1, 0, 0],
      configLatticePoints: TWO_ALONG_C.points,
      configTransformation: TWO_ALONG_C.T,
      showVacancies: true,
      highlight: null,
      fallbackColor: "#999999",
      fallbackRadius: 1.0,
    });

    const drawn = makeDrawnSites(
      TWO_SITE,
      TWO_ALONG_C.points,
      null,
      undefined,
      null,
      drawing.expansion,
    );

    // The drawn sites are sublattice-major: (b 0, cell 0), (b 0, cell 1),
    // (b 1, cell 0), (b 1, cell 1). The Cd belongs to the second of them.
    //
    // Read cell-major instead, that site would take entry `1 * 2 + 0` = 2,
    // which is 0, and the Cd would land on the third -- so the drawing tells
    // the two readings apart even though it is walked in one order throughout.
    assert.equal(drawn.length, 4);
    assert.deepEqual(
      drawn.map((d) => d.occupant),
      ["Mg", "Cd", "Mg", "Mg"],
    );
  });

  it("counts the occupation over the right sublattices", () => {
    // `drawnOccupants` and `highlighted` walk the occupation directly rather
    // than through the expansion, so they carry the convention too and are
    // able to disagree with the drawing if only one of the two is fixed.
    const drawing = makeConfigurationDrawing({
      geometry: TWO_SITE,
      occupants: ATOMIC,
      atomParams: ATOM_PARAMS,
      occupation: [0, 1, 0, 0],
      configLatticePoints: TWO_ALONG_C.points,
      configTransformation: TWO_ALONG_C.T,
      showVacancies: true,
      highlight: {kind: "occupant", value: "Cd"},
      fallbackColor: "#999999",
      fallbackRadius: 1.0,
    });
    assert.equal(drawing.highlighted, 1);
    assert.deepEqual(drawing.drawnOccupants, ["Mg", "Cd"]);
  });
});

describe("a block that repeats the configuration's cell", () => {
  // The configuration is enumerated in a 1x1x2 cell; the block drawn is that
  // cell doubled along c, so four prim cells. Every site of the block belongs
  // to one of the configuration's two cells, and the occupation has entries
  // for those two alone.
  //
  // Got wrong once, in the way that is easy to get wrong: the block's own
  // index was used to read the occupation, so everything past the first copy
  // read past the end of it and drew nothing at all. The block filled a corner
  // of its own outline and the count above the drawing never moved.
  const BLOCK_POINTS = [
    [0, 0, 0],
    [0, 0, 1],
    [0, 0, 2],
    [0, 0, 3],
  ];

  it("repeats the occupation over every copy", () => {
    // Mg at (0,0,0), Cd at (0,0,1), in the configuration's own cell.
    const drawing = drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T);
    const drawn = makeDrawnSites(
      GEOMETRY,
      BLOCK_POINTS,
      null,
      undefined,
      null,
      drawing.expansion,
    );

    // Four sites, not two: the block is twice the configuration's cell.
    assert.equal(drawn.length, 4);
    assert.deepEqual(
      drawn.map((d) => d.occupant),
      ["Mg", "Cd", "Mg", "Cd"],
    );
  });

  it("counts the highlight over the configuration, not the block", () => {
    // `highlighted` is what the configuration holds -- one Cd -- while the
    // block on screen shows two of it. The two answer different questions and
    // the chip above the drawing reports the view's, not this.
    const drawing = drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T, {
      highlight: {kind: "occupant", value: "Cd"},
    });
    assert.equal(drawing.highlighted, 1);

    const drawn = makeDrawnSites(
      GEOMETRY,
      BLOCK_POINTS,
      null,
      undefined,
      null,
      drawing.expansion,
    );
    const ringed = drawn.filter((d) => drawing.table[d.drawIndex].isHighlighted);
    assert.equal(ringed.length, 2);
  });
});

describe("hiding vacancies", () => {
  const WITH_VA = {
    ...GEOMETRY,
    sites: [
      {
        sublattice: 0,
        coordinate_cart: [0, 0, 0],
        occ_dof: ["Va", "O"],
        site_name: "s1",
      },
    ],
  } as unknown as PrimGeometryData;

  const OCCUPANTS: Record<string, PrimOccupant> = {
    Va: {
      name: "Va",
      chemical_name: "Va",
      is_atomic: true,
      atoms: [{name: "Va", coordinate_cart: [0, 0, 0]}],
    },
    O: {
      name: "O",
      chemical_name: "O",
      is_atomic: true,
      atoms: [{name: "O", coordinate_cart: [0, 0, 0]}],
    },
  };

  function drawnWith(showVacancies: boolean) {
    const drawing = makeConfigurationDrawing({
      geometry: WITH_VA,
      occupants: OCCUPANTS,
      atomParams: {Va: {color: "#dcdcdc", radius: 1.0}, O: {color: "#ff0000", radius: 1.0}},
      occupation: [0, 1],
      configLatticePoints: TWO_ALONG_C.points,
      configTransformation: TWO_ALONG_C.T,
      showVacancies,
      highlight: null,
      fallbackColor: "#999999",
      fallbackRadius: 1.0,
    });
    return makeDrawnSites(
      WITH_VA,
      TWO_ALONG_C.points,
      null,
      undefined,
      null,
      drawing.expansion,
    );
  }

  it("draws the vacancy when it is shown", () => {
    const drawn = drawnWith(true);
    assert.equal(drawn.length, 2);
    assert.deepEqual(
      drawn.map((d) => d.occupant),
      ["Va", "O"],
    );
  });

  it("leaves the site empty when it is hidden", () => {
    const drawn = drawnWith(false);
    assert.equal(drawn.length, 1);
    assert.equal(drawn[0].occupant, "O");
  });
});

describe("a molecular occupant", () => {
  const CO_GEOMETRY = {
    ...GEOMETRY,
    sites: [
      {
        sublattice: 0,
        coordinate_cart: [0, 0, 0],
        occ_dof: ["CO.x", "CO.z"],
        site_name: "s1",
      },
    ],
  } as unknown as PrimGeometryData;

  const MOLECULES: Record<string, PrimOccupant> = {
    "CO.x": {
      name: "CO.x",
      chemical_name: "CO",
      is_atomic: false,
      atoms: [
        {name: "C", coordinate_cart: [-0.5, 0, 0]},
        {name: "O", coordinate_cart: [0.5, 0, 0]},
      ],
    },
    "CO.z": {
      name: "CO.z",
      chemical_name: "CO",
      is_atomic: false,
      atoms: [
        {name: "C", coordinate_cart: [0, 0, -0.5]},
        {name: "O", coordinate_cart: [0, 0, 0.5]},
      ],
    },
  };

  it("draws one sphere per atom, offset from the site", () => {
    const drawing = makeConfigurationDrawing({
      geometry: CO_GEOMETRY,
      occupants: MOLECULES,
      atomParams: {C: {color: "#333333", radius: 0.7}, O: {color: "#ff0000", radius: 0.6}},
      occupation: [0, 1],
      configLatticePoints: TWO_ALONG_C.points,
      configTransformation: TWO_ALONG_C.T,
      showVacancies: true,
      highlight: null,
      fallbackColor: "#999999",
      fallbackRadius: 1.0,
    });
    const drawn = makeDrawnSites(
      CO_GEOMETRY,
      TWO_ALONG_C.points,
      null,
      undefined,
      null,
      drawing.expansion,
    );

    // Two sites, two atoms each.
    assert.equal(drawn.length, 4);
    assert.deepEqual(
      drawn.map((d) => d.atom),
      ["C", "O", "C", "O"],
    );
    // The first cell holds CO.x, which lies along a.
    assert.deepEqual(drawn[0].coordinate_cart, [-0.5, 0, 0]);
    assert.deepEqual(drawn[1].coordinate_cart, [0.5, 0, 0]);
    // The second holds CO.z, in the cell at (0,0,1), so along c and lifted.
    assert.deepEqual(drawn[2].coordinate_cart, [0, 0, A - 0.5]);
    assert.deepEqual(drawn[3].coordinate_cart, [0, 0, A + 0.5]);

    // A site is one site however many spheres it drew.
    assert.deepEqual(
      drawn.map((d) => d.atomIndex),
      [0, 1, 0, 1],
    );
  });

  it("turns the molecule with an applied operation", () => {
    const drawing = makeConfigurationDrawing({
      geometry: CO_GEOMETRY,
      occupants: MOLECULES,
      atomParams: {C: {color: "#333333", radius: 0.7}, O: {color: "#ff0000", radius: 0.6}},
      occupation: [0, 0],
      configLatticePoints: TWO_ALONG_C.points,
      configTransformation: TWO_ALONG_C.T,
      showVacancies: true,
      highlight: null,
      fallbackColor: "#999999",
      fallbackRadius: 1.0,
    });
    // A quarter turn about x_3 carries a CO lying along a onto one along b.
    const drawn = makeDrawnSites(
      CO_GEOMETRY,
      [[0, 0, 0]],
      null,
      {
        matrix: [
          [0, -1, 0],
          [1, 0, 0],
          [0, 0, 1],
        ],
        translation: [0, 0, 0],
      },
      null,
      drawing.expansion,
    );

    assert.deepEqual(drawn[0].coordinate_cart, [0, -0.5, 0]);
    assert.deepEqual(drawn[1].coordinate_cart, [0, 0.5, 0]);
  });
});

describe("highlighting", () => {
  it("picks out an occupant, and counts it over the configuration", () => {
    const drawing = drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T, {
      highlight: {kind: "occupant", value: "Cd"},
    });
    assert.equal(drawing.highlighted, 1);

    const drawn = makeDrawnSites(
      GEOMETRY,
      TWO_ALONG_C.points,
      null,
      undefined,
      null,
      drawing.expansion,
    );
    assert.equal(drawing.table[drawn[0].drawIndex].isHighlighted, false);
    assert.equal(drawing.table[drawn[1].drawIndex].isHighlighted, true);
  });

  it("picks out a species, over the occupants that share it", () => {
    const drawing = drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T, {
      highlight: {kind: "chemical", value: "Mg"},
    });
    assert.equal(drawing.highlighted, 1);
  });

  it("counts nothing when nothing is highlighted", () => {
    assert.equal(
      drawingFor([0, 1], TWO_ALONG_C.points, TWO_ALONG_C.T).highlighted,
      null,
    );
  });
});
