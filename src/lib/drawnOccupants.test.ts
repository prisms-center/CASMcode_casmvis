// Fixed cases for what the legend names.
//
// The rule the legend exists for is a negative one -- an occupant the prim
// allows and the drawing does not show is not a row -- and a negative is what
// no amount of looking at the screen settles: a missing row and a row for
// something that happens not to be in view look alike. So the cases here are
// mostly about what is *absent*, and about the two places a row can be lost:
// an occupant nothing puts on a site, and an occupant that draws nothing.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {PrimGeometryData} from "./primGeometry.ts";
import type {PrimOccupant} from "./primOccupants.ts";
import {
  configurationLegendEntries,
  occupantLegendEntries,
  primLegendEntries,
} from "./drawnOccupants.ts";

// A binary prim of two sublattices. The second site defaults to the occupant
// the first one allows second, so "what is allowed" and "what is drawn" are
// different sets in both directions.
const BINARY = {
  proj_id: "test",
  lattice_vectors: [
    [4.0, 0.0, 0.0],
    [0.0, 4.0, 0.0],
    [0.0, 0.0, 4.0],
  ],
  sites: [
    {
      sublattice: 0,
      occ_dof: ["Mg", "Cd"],
      occ_dof_chemical_name: ["Mg", "Cd"],
      default_occ: "Mg",
      default_chemical_name: "Mg",
      asymmetric_unit_index: 0,
    },
    {
      sublattice: 1,
      occ_dof: ["Cd", "Mg"],
      occ_dof_chemical_name: ["Cd", "Mg"],
      default_occ: "Cd",
      default_chemical_name: "Cd",
      asymmetric_unit_index: 1,
    },
  ],
  species: {
    Mg: {color: "#8cc846", radius_pm: 150.0},
    Cd: {color: "#c8468c", radius_pm: 155.0},
  },
} as unknown as PrimGeometryData;

// Both sites default to Mg, and Cd is allowed on both and drawn on neither.
// This is the case the whole feature is for.
const BINARY_ALL_MG = {
  ...BINARY,
  sites: [
    BINARY.sites[0],
    {...BINARY.sites[1], default_occ: "Mg", default_chemical_name: "Mg"},
  ],
} as unknown as PrimGeometryData;

// Two occupants of one species, which the two occupant colorings treat
// differently: by chemical name they are one marker, by occupant they are two.
const LABELLED = {
  ...BINARY,
  sites: [
    {
      sublattice: 0,
      occ_dof: ["Mg1", "Mg2"],
      occ_dof_chemical_name: ["Mg", "Mg"],
      default_occ: "Mg1",
      default_chemical_name: "Mg",
      asymmetric_unit_index: 0,
    },
    {
      sublattice: 1,
      occ_dof: ["Mg2", "Mg1"],
      occ_dof_chemical_name: ["Mg", "Mg"],
      default_occ: "Mg2",
      default_chemical_name: "Mg",
      asymmetric_unit_index: 0,
    },
  ],
} as unknown as PrimGeometryData;

describe("the legend of a prim viewer", () => {
  it("names the default occupants and not what is merely allowed", () => {
    assert.deepEqual(
      primLegendEntries(BINARY_ALL_MG, "default_chemical_name").map(
        (row) => row.name,
      ),
      ["Mg"],
    );
  });

  it("names one row per default occupant, in basis order", () => {
    assert.deepEqual(
      primLegendEntries(BINARY, "default_chemical_name"),
      [
        {key: "Mg", color: "#8cc846", name: "Mg"},
        {key: "Cd", color: "#c8468c", name: "Cd"},
      ],
    );
  });

  it("falls back to the fallback color, as the drawing does", () => {
    const unlisted = {
      ...BINARY,
      species: {},
    } as unknown as PrimGeometryData;
    // Not the species table's color, because there is no species table: a
    // legend naming any other color would be wrong about its own marker.
    assert.deepEqual(
      primLegendEntries(unlisted, "default_chemical_name").map(
        (row) => row.color,
      ),
      ["#b0b0b0", "#b0b0b0"],
    );
  });

  it("gives two occupants of one species one row when they draw alike", () => {
    // Colored by chemical name the drawing cannot tell Mg1 from Mg2, and two
    // identical dots against two names would claim it could.
    assert.deepEqual(
      primLegendEntries(LABELLED, "default_chemical_name").map(
        (row) => row.name,
      ),
      ["Mg"],
    );
  });

  it("gives them a row each when they are drawn apart", () => {
    const rows = primLegendEntries(LABELLED, "default_occ");
    assert.deepEqual(
      rows.map((row) => row.name),
      ["Mg1", "Mg2"],
    );
    // Shades of the one species color, which is what tells them apart on
    // screen, so the two rows are not the same dot twice.
    assert.notEqual(rows[0].color, rows[1].color);
  });

  it("names nothing when a marker does not stand for an occupant", () => {
    // Colored by orbit, a dot means "these sites are equivalent". Pairing
    // occupant names with those colors would be a key to another drawing.
    assert.deepEqual(primLegendEntries(BINARY, "asymmetric_unit"), []);
  });

  it("names nothing before the prim has arrived", () => {
    assert.deepEqual(primLegendEntries(null, "default_chemical_name"), []);
  });
});

const CO_X: PrimOccupant = {
  name: "CO.x",
  chemical_name: "CO",
  is_atomic: false,
  atoms: [
    {name: "C", coordinate_cart: [-0.5, 0, 0]},
    {name: "O", coordinate_cart: [0.5, 0, 0]},
  ],
};

const O2: PrimOccupant = {
  name: "O2",
  chemical_name: "O2",
  is_atomic: false,
  atoms: [
    {name: "O", coordinate_cart: [0, 0, -0.6]},
    {name: "O", coordinate_cart: [0, 0, 0.6]},
  ],
};

const MG: PrimOccupant = {
  name: "Mg",
  chemical_name: "Mg",
  is_atomic: true,
  atoms: [{name: "Mg", coordinate_cart: [0, 0, 0]}],
};

const ATOM_PARAMS = {
  C: {color: "#333333", radius: 0.7},
  O: {color: "#ff0000", radius: 0.6},
  Mg: {color: "#8cc846", radius: 0.75},
};

describe("the rows one occupant brings", () => {
  it("gives an atomic occupant one row of its own name", () => {
    assert.deepEqual(occupantLegendEntries(MG, ATOM_PARAMS, "#b0b0b0"), [
      {key: "Mg", color: "#8cc846", name: "Mg"},
    ]);
  });

  it("gives a molecular occupant a row per atom drawn", () => {
    // The occupant is not a marker anywhere on screen -- what is there is a C
    // and an O half an Angstrom either side of the site -- so the atom is what
    // the row is named for, and the occupant follows it.
    assert.deepEqual(occupantLegendEntries(CO_X, ATOM_PARAMS, "#b0b0b0"), [
      {key: "CO.x C", color: "#333333", name: "C — CO.x"},
      {key: "CO.x O", color: "#ff0000", name: "O — CO.x"},
    ]);
  });

  it("gives a repeated atom one row", () => {
    // Two O spheres are one marker and one thing to say about it.
    assert.deepEqual(occupantLegendEntries(O2, ATOM_PARAMS, "#b0b0b0"), [
      {key: "O2 O", color: "#ff0000", name: "O — O2"},
    ]);
  });

  it("takes the fallback color for an atom with no draw parameters", () => {
    assert.deepEqual(
      occupantLegendEntries(CO_X, {}, "#b0b0b0").map((row) => row.color),
      ["#b0b0b0", "#b0b0b0"],
    );
  });
});

describe("the legend of a configuration", () => {
  const SITES = [{occ_dof: ["Mg", "CO.x"]}, {occ_dof: ["CO.x", "Mg"]}];
  const OCCUPANTS = {Mg: MG, "CO.x": CO_X};

  it("names only what was found to draw", () => {
    assert.deepEqual(
      configurationLegendEntries(
        SITES,
        OCCUPANTS,
        new Set(["Mg"]),
        ATOM_PARAMS,
        "#b0b0b0",
      ).map((row) => row.name),
      ["Mg"],
    );
  });

  it("orders the rows by the prim, whatever order they were found in", () => {
    // `drawn` is a set and carries no order of its own; the prim's does not
    // move while the prim does not, so a row stays where it was as
    // configurations are stepped through and only appears and disappears.
    assert.deepEqual(
      configurationLegendEntries(
        SITES,
        OCCUPANTS,
        new Set(["CO.x", "Mg"]),
        ATOM_PARAMS,
        "#b0b0b0",
      ).map((row) => row.name),
      ["Mg", "C — CO.x", "O — CO.x"],
    );
  });

  it("names an occupant once however many sites allow it", () => {
    // Both sublattices allow both, and the legend is a key to the drawing
    // rather than a table of the basis.
    assert.equal(
      configurationLegendEntries(
        SITES,
        OCCUPANTS,
        new Set(["Mg"]),
        ATOM_PARAMS,
        "#b0b0b0",
      ).length,
      1,
    );
  });

  it("skips an occupant the prim could not describe", () => {
    // `parsePrimOccupants` answers for every name in `occ_dof`, so this is a
    // case that should not arise; a missing row is a better answer to it than
    // a row that cannot say what it is a marker for.
    assert.deepEqual(
      configurationLegendEntries(
        SITES,
        {Mg: MG},
        new Set(["Mg", "CO.x"]),
        ATOM_PARAMS,
        "#b0b0b0",
      ).map((row) => row.name),
      ["Mg"],
    );
  });
});
