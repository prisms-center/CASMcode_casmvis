// Fixed cases for what a closed settings section says on its header.
//
// The behaviour these pin down: a section whose default means *nothing
// chosen* says nothing, a section that always has a value always says one,
// and the supercell reads the product of its two factors rather than either
// of them -- naming the cell where it can be named and counting primitive
// cells where it cannot.
//
// The worked examples are the table in `Prim_viewer_design.md`.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  backgroundGridValue,
  highlightingValue,
  markersValue,
  supercellValue,
  symmetryValue,
  viewOptionsValue,
} from "./sectionValues.ts";

const IDENTITY = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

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

describe("the supercell", () => {
  it("names the primitive cell", () => {
    assert.equal(supercellValue(IDENTITY, 1), "primitive, vol. 1");
  });

  it("reads a diagonal off its diagonal", () => {
    const T = [
      [2, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    assert.equal(supercellValue(T, 1), "2×1×1, vol. 2");
  });

  it("counts cells when there is no diagonal to read", () => {
    // The conventional cell of an FCC prim: volume 4, no shape to name until
    // the conventional cell can be asked for.
    const T = [
      [-1, 1, 1],
      [1, -1, 1],
      [1, 1, -1],
    ];
    assert.equal(supercellValue(T, 1), "vol. 4");
  });

  it("reads the product of the two factors, not either one", () => {
    // The multiplier scales every entry, so a 2x volume at mult 2 is 8x2.
    assert.equal(supercellValue(IDENTITY, 2), "2×2×2, vol. 8");
    const T = [
      [2, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    assert.equal(supercellValue(T, 2), "4×2×2, vol. 16");
  });

  it("counts a left-handed cell by its size, not its sign", () => {
    const T = [
      [-1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    assert.equal(supercellValue(T, 1), "-1×1×1, vol. 1");
  });
});
