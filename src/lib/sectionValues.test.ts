// Fixed cases for what a closed settings section says on its header.
//
// The behaviour these pin down: a section whose default means *nothing
// chosen* says nothing, and a section that always has a value always says
// one. The Supercell section is neither and is not here: it always has a
// value and says none of it, the Summary block at the head of the rail
// carrying every reading it could take.
//
// The worked examples are the table in `Prim_viewer_design.md`.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  backgroundGridValue,
  highlightingValue,
  markersValue,
  symmetryValue,
  viewOptionsValue,
} from "./sectionValues.ts";

describe("a section with nothing chosen", () => {
  it("says nothing", () => {
    assert.equal(highlightingValue("default_occ", ""), null);
    assert.equal(symmetryValue(null), null);
    assert.equal(symmetryValue(undefined), null);
    assert.equal(backgroundGridValue("none"), null);
  });

  it("speaks as soon as something is chosen", () => {
    assert.equal(highlightingValue("default_occ", "Si"), "occ. Si");
    assert.equal(symmetryValue("2 x, x, -x"), "2 x, x, -x");
    assert.equal(backgroundGridValue("primitive"), "primitive cells");
  });
});

describe("highlighting names the attribute as well as the value", () => {
  it("tells the four occupant attributes apart", () => {
    assert.equal(highlightingValue("default_occ", "Si"), "occ. Si");
    assert.equal(highlightingValue("default_chemical_name", "Si"), "chem. Si");
    assert.equal(highlightingValue("occ_dof", "Si"), "allows Si");
    assert.equal(highlightingValue("occ_dof_chemical_name", "Si"), "allows chem. Si");
  });

  it("uses CASM's own name for a sublattice index", () => {
    assert.equal(highlightingValue("sublattice", "1"), "b 1");
  });

  it("stays inside the width the rail has for a value", () => {
    // 27 characters is 184px at 11px in the rail's mono; see the design notes.
    for (const [key, value] of [
      ["occ_dof_chemical_name", "Si"],
      ["pointgroup_international", "m-3m"],
      ["site_name", "s1"],
      ["local_dof", "disp"],
    ] as [string, string][]) {
      const shown = highlightingValue(key, value);
      assert.ok(shown !== null && shown.length <= 27, `${shown} is too wide`);
    }
  });

  it("falls back to the value alone for an attribute it does not know", () => {
    assert.equal(highlightingValue("something_new", "x"), "x");
  });
});

describe("a section that always has a value", () => {
  it("carries the unit on a number that has one", () => {
    assert.equal(markersValue(1.0), "size 1.0×");
    assert.equal(markersValue(0.5), "size 0.5×");
  });

  it("names the cells that are outlined, projection being set elsewhere", () => {
    assert.equal(viewOptionsValue("unit"), "unit cells");
    assert.equal(viewOptionsValue("primitive"), "primitive cells");
    assert.equal(viewOptionsValue("none"), "no cells");
  });
});
