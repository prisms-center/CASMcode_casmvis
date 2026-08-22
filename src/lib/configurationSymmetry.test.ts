// What a configuration may be highlighted by, and when a symmetry answer is
// allowed to be shown at all.
//
// The second is the one worth testing hardest. A symmetry answer paired with
// the wrong configuration is not visible as an error: the rings and the hover
// card go on saying something perfectly plausible about sites that do not have
// it. So the check is here, apart from the page, where the cases that have to
// fail can be written down one at a time.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import type {ConfigurationSymmetryData} from "./enumGeometry.ts";
import {
  CONFIGURATION_PRIM_ATTRIBUTES,
  CONFIGURATION_SYMMETRY_ATTRIBUTES,
  asymmetricUnitAt,
  configurationSymmetryValues,
  getConfigurationSymmetryAttribute,
  symmetryAnswers,
} from "./configurationSymmetry.ts";

const T = [
  [2, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

const SYMMETRY = {
  proj_id: "MgCd_o",
  enum_id: "enum-1",
  source: "set",
  supercell_name: "SCEL2_2_1_1_0_0_0",
  configuration_id: "3",
  transformation_matrix_to_super: T,
  n_sites: 4,
  n_factor_group_operations: 4,
  asymmetric_unit_index: [0, 0, 1, 2],
  asymmetric_units: [
    {
      name: "s1",
      n_sites: 2,
      n_operations: 4,
      pointgroup_international: "4/mmm",
      pointgroup_schoenflies: "D4h",
    },
    {
      name: "s2",
      n_sites: 1,
      n_operations: 2,
      pointgroup_international: "mm2",
      pointgroup_schoenflies: "C2v",
    },
    {
      name: "s3",
      n_sites: 1,
      n_operations: 4,
      pointgroup_international: "4/mmm",
      pointgroup_schoenflies: "D4h",
    },
  ],
  is_primitive: true,
  primitive_transformation_matrix_to_super: T,
} as ConfigurationSymmetryData;

const ASK = {
  proj_id: "MgCd_o",
  enum_id: "enum-1",
  source: "set",
  supercell_name: "SCEL2_2_1_1_0_0_0",
  configuration_id: "3",
  transformation_matrix_to_super: T,
};

describe("what a configuration can be highlighted by", () => {
  it("drops the three attributes that answer with the prim's symmetry", () => {
    const keys = CONFIGURATION_PRIM_ATTRIBUTES.map((a) => a.key);
    // An occupation breaks symmetry, so on a configuration these three
    // describe a different crystal.
    assert.equal(keys.includes("site_name"), false);
    assert.equal(keys.includes("pointgroup_international"), false);
    assert.equal(keys.includes("pointgroup_schoenflies"), false);
  });

  it("keeps the prim's default occupant, which is the point of it", () => {
    // Deliberately the *prim's* default: it is what a reader picks out to see
    // which sites have flipped away from it.
    const keys = CONFIGURATION_PRIM_ATTRIBUTES.map((a) => a.key);
    assert.equal(keys.includes("default_occ"), true);
    assert.equal(keys.includes("default_chemical_name"), true);
  });

  it("offers the configuration's own three in their place", () => {
    assert.equal(CONFIGURATION_SYMMETRY_ATTRIBUTES.length, 3);
    // Keyed apart from the prim's, since two of them name the same question
    // and would otherwise carry the same string into one select.
    for (const attribute of CONFIGURATION_SYMMETRY_ATTRIBUTES) {
      assert.equal(
        CONFIGURATION_PRIM_ATTRIBUTES.some((a) => a.key === attribute.key),
        false,
      );
      assert.equal(getConfigurationSymmetryAttribute(attribute.key), attribute);
    }
  });

  it("is not confused by a prim attribute's key", () => {
    assert.equal(getConfigurationSymmetryAttribute("pointgroup_international"), null);
    assert.equal(getConfigurationSymmetryAttribute("sublattice"), null);
  });
});

describe("the values one of them offers", () => {
  it("names each orbit once, in CASM's order", () => {
    assert.deepEqual(
      configurationSymmetryValues(SYMMETRY, CONFIGURATION_SYMMETRY_ATTRIBUTES[0]),
      ["s1", "s2", "s3"],
    );
  });

  it("names a shared point group once", () => {
    // `s1` and `s3` have the same site symmetry, and the select offers it
    // once -- picking it takes both orbits.
    assert.deepEqual(
      configurationSymmetryValues(SYMMETRY, CONFIGURATION_SYMMETRY_ATTRIBUTES[1]),
      ["4/mmm", "mm2"],
    );
  });

  it("offers nothing at all with no symmetry in hand", () => {
    // Not the prim's values under a configuration's label.
    assert.deepEqual(
      configurationSymmetryValues(null, CONFIGURATION_SYMMETRY_ATTRIBUTES[0]),
      [],
    );
  });
});

describe("which orbit a site is in", () => {
  it("reads the linear site index", () => {
    assert.equal(asymmetricUnitAt(SYMMETRY, 0)?.name, "s1");
    assert.equal(asymmetricUnitAt(SYMMETRY, 2)?.name, "s2");
    assert.equal(asymmetricUnitAt(SYMMETRY, 3)?.name, "s3");
  });

  it("says nothing about an index it does not cover", () => {
    assert.equal(asymmetricUnitAt(SYMMETRY, 4), null);
    assert.equal(asymmetricUnitAt(SYMMETRY, -1), null);
  });
});

describe("whether a symmetry answer may be shown", () => {
  it("accepts the configuration it answers for", () => {
    assert.equal(symmetryAnswers(SYMMETRY, ASK), true);
  });

  it("refuses another configuration of the same supercell", () => {
    // The case a matrix check alone lets through: every configuration of one
    // supercell shares its matrix, so the id has to be checked too. This is
    // the ordinary step -- next configuration, same cell -- and it is where a
    // stale answer would land most often.
    assert.equal(
      symmetryAnswers(SYMMETRY, {...ASK, configuration_id: "4"}),
      false,
    );
  });

  it("refuses the same id in another supercell", () => {
    // A set numbers its configurations from zero within each supercell, so an
    // id alone names one in every cell at once.
    assert.equal(
      symmetryAnswers(SYMMETRY, {...ASK, supercell_name: "SCEL3_3_1_1_0_0_0"}),
      false,
    );
  });

  it("refuses another collection, enumeration or project", () => {
    assert.equal(symmetryAnswers(SYMMETRY, {...ASK, source: "list"}), false);
    assert.equal(symmetryAnswers(SYMMETRY, {...ASK, enum_id: "enum-2"}), false);
    assert.equal(symmetryAnswers(SYMMETRY, {...ASK, proj_id: "SiGe_occ"}), false);
  });

  it("refuses a matrix that is not the one drawn", () => {
    // Checked as well as the names, though the names already decide it: this
    // is what pairs the answer with the *geometry* on screen, which is checked
    // against the same matrix.
    assert.equal(
      symmetryAnswers(SYMMETRY, {
        ...ASK,
        transformation_matrix_to_super: [
          [1, 0, 0],
          [0, 2, 0],
          [0, 0, 1],
        ],
      }),
      false,
    );
  });

  it("refuses when there is no answer, or nothing to check it against", () => {
    assert.equal(symmetryAnswers(null, ASK), false);
    assert.equal(
      symmetryAnswers(SYMMETRY, {...ASK, transformation_matrix_to_super: null}),
      false,
    );
  });
});
