// Fixed cases for the enumerations viewer's state text.
//
// What matters about it is the same three things the prim viewer's state is
// held to -- a view written out comes back the same view, a text written by
// hand is read as far as it makes sense and refused where it does not, and a
// refusal says what to fix -- and one thing more: the state names a
// configuration, which the prim viewer's has no counterpart for.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  ENUM_VIEW_STATE_VERSION,
  formatEnumViewState,
  parseEnumViewState,
} from "./enumViewState.ts";
import type {EnumViewState} from "./enumViewState.ts";
import {configurationName, configurationParts} from "./enumNames.ts";

// A view with every group set to something other than its default, so that a
// round trip that dropped a field would show.
const STATE: EnumViewState = {
  project: "SiGe_occ",
  configuration: {
    enum_id: "enum.1",
    source: "list",
    name: "SCEL4_2_2_1_0_0_0/12",
  },
  highlighting: {
    key: "occupant",
    value: "Ge",
    show_vacancies: false,
  },
  markers: {scale: 0.75, unhighlighted_scale: 0.4, outline_width: 0.2},
  repetition: {
    matrix: [
      [2, 1, 0],
      [0, 2, 0],
      [0, 0, 2],
    ],
  },
  view_options: {
    projection: "orthographic",
    cell_lines: "unit",
    master_grid: "primitive",
    origin: "center",
    primitive_lattice_vectors: "cartesian",
    unit_cell_lattice_vectors: "origin",
    periodic_images: "off",
  },
  background_grid: {
    lattice: "unit",
    cell: "chosen",
    chosen: [
      [1, 0, 0],
      [0, 1, 0],
    ],
    vectors: "origin",
  },
  projection_axes: {mode: "frac_unit", order: "b3, b1", max_index: 4},
  rotation: {basis: "supercell", angle: 0.25},
  view: {
    axes: {b1: [1, 0, 0], b2: [0, 1, 0], b3: [0, 0, 1]},
    target: [1, 1, 1],
    height: 12.5,
  },
};

describe("the enumerations viewer's state text", () => {
  it("comes back as it went out", () => {
    const {state, problems} = parseEnumViewState(formatEnumViewState(STATE));
    assert.deepEqual(problems, []);
    assert.deepEqual(state, STATE);
  });

  it("says which version wrote it", () => {
    const written = JSON.parse(formatEnumViewState(STATE));
    assert.equal(written.version, ENUM_VIEW_STATE_VERSION);
  });

  it("writes the prim for a reader, and does not read it back", () => {
    const lattice = [
      [0, 2, 2],
      [2, 0, 2],
      [2, 2, 0],
    ];
    const text = formatEnumViewState({...STATE, prim: {lattice_vectors: lattice}});
    assert.deepEqual(JSON.parse(text).prim.lattice_vectors, lattice);
    assert.equal(parseEnumViewState(text).state?.prim, undefined);
  });

  it("keeps a row of numbers on one line, to be read", () => {
    const text = formatEnumViewState(STATE);
    assert.ok(text.includes("[2, 1, 0],"), text);
    assert.ok(text.includes('"b3": [0, 0, 1]'), text);
  });

  it("reads a fragment as the settings it names and no others", () => {
    const {state, problems} = parseEnumViewState(
      '{"view_options": {"projection": "orthographic"}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state, {view_options: {projection: "orthographic"}});
  });

  it("refuses a text that names nothing this view has", () => {
    const {state, problems} = parseEnumViewState('{"symmetry": {"operation": 3}}');
    assert.equal(state, null);
    assert.equal(problems.length, 1);
  });

  it("names every fault, not the first", () => {
    const {state, problems} = parseEnumViewState(
      '{"view_options": {"projection": "ortho", "cell_lines": "cells"},' +
        ' "markers": {"scale": 12}}',
    );
    assert.equal(state, null);
    assert.equal(problems.length, 3);
  });

  it("refuses an empty box, and says so", () => {
    const {state, problems} = parseEnumViewState("   ");
    assert.equal(state, null);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /empty/);
  });
});

describe("the configuration a state names", () => {
  it("carries the enumeration, the source and the full name", () => {
    const {state, problems} = parseEnumViewState(
      '{"configuration": {"enum_id": "enum.1", "source": "set",' +
        ' "name": "SCEL4_2_2_1_0_0_0/12"}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state?.configuration, {
      enum_id: "enum.1",
      source: "set",
      name: "SCEL4_2_2_1_0_0_0/12",
    });
  });

  it("refuses a name that is not a supercell and an id", () => {
    for (const bad of ["12", "SCEL4_2_2_1_0_0_0", "/12", "SCEL4_2_2_1_0_0_0/"]) {
      const {state, problems} = parseEnumViewState(
        `{"configuration": {"name": ${JSON.stringify(bad)}}}`,
      );
      assert.equal(state, null, bad);
      assert.equal(problems.length, 1, bad);
      assert.match(problems[0], /configuration\.name/, bad);
    }
  });

  it("refuses a source that is neither a set nor a list", () => {
    const {state, problems} = parseEnumViewState(
      '{"configuration": {"source": "collection"}}',
    );
    assert.equal(state, null);
    assert.match(problems[0], /configuration\.source/);
  });

  // The name is written by one and split by the other, and nothing else joins
  // them: a name that would not split is refused before it reaches the page.
  it("splits back into the two halves it was joined from", () => {
    for (const [supercell, id] of [
      ["SCEL4_2_2_1_0_0_0", "12"],
      ["SCEL1_1_1_1_0_0_0", "0"],
    ]) {
      const name = configurationName(supercell, id);
      assert.deepEqual(configurationParts(name), {
        supercell_name: supercell,
        configuration_id: id,
      });
    }
  });

  it("has nothing to split out of a name with no separator in it", () => {
    for (const bad of ["12", "SCEL4_2_2_1_0_0_0", "/12", "SCEL4_2_2_1_0_0_0/"]) {
      assert.equal(configurationParts(bad), null, bad);
    }
  });
});

describe("the repetition a state names", () => {
  it("carries the matrix and nothing about how it was typed", () => {
    const written = JSON.parse(formatEnumViewState(STATE));
    assert.deepEqual(Object.keys(written.repetition), ["matrix"]);
  });

  it("refuses one that is not three rows of three whole numbers", () => {
    for (const bad of [
      '{"repetition": {"matrix": [[1, 0, 0], [0, 1, 0]]}}',
      '{"repetition": {"matrix": [[1, 0], [0, 1], [0, 0]]}}',
      '{"repetition": {"matrix": [[1.5, 0, 0], [0, 1, 0], [0, 0, 1]]}}',
      '{"repetition": {"matrix": "diag(2)"}}',
    ]) {
      const {state, problems} = parseEnumViewState(bad);
      assert.equal(state, null, bad);
      assert.ok(problems.length > 0, bad);
      assert.match(problems[0], /repetition\.matrix/, bad);
    }
  });
});

describe("the markers a state names", () => {
  it("holds each of the three to its own limits", () => {
    for (const [field, value] of [
      ["scale", 99],
      ["unhighlighted_scale", 2],
      ["outline_width", -1],
    ] as const) {
      const {state, problems} = parseEnumViewState(
        `{"markers": {${JSON.stringify(field)}: ${value}}}`,
      );
      assert.equal(state, null, field);
      assert.equal(problems.length, 1, field);
      assert.match(problems[0], new RegExp(`markers\\.${field}`), field);
    }
  });

  it("takes whether vacancies are drawn, which the prim viewer has no say in", () => {
    const {state, problems} = parseEnumViewState(
      '{"highlighting": {"show_vacancies": false}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state?.highlighting, {show_vacancies: false});
  });
});

// The row under the drawing, which is a group of its own and not part of the
// Projection axes panel: an angle written where it used to live names nothing
// this view has, and the reader says so rather than turning by it.
describe("the row that turns the view", () => {
  it("carries what the row is set to, apart from the panel", () => {
    const {state, problems} = parseEnumViewState(
      '{"rotation": {"basis": "unit", "angle": 45}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state?.rotation, {basis: "unit", angle: 45});
  });

  it("refuses a basis that is none of the five", () => {
    const {state, problems} = parseEnumViewState(
      '{"rotation": {"basis": "screen"}}',
    );
    assert.equal(state, null);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /rotation\.basis/);
  });

  it("holds the angle to a turn the row could be set to", () => {
    for (const bad of [0, 361]) {
      const {state, problems} = parseEnumViewState(
        `{"rotation": {"angle": ${bad}}}`,
      );
      assert.equal(state, null, String(bad));
      assert.equal(problems.length, 1, String(bad));
      assert.match(problems[0], /rotation\.angle/, String(bad));
    }
  });

  it("no longer takes an angle from the Projection axes panel", () => {
    const {state, problems} = parseEnumViewState('{"projection_axes": {"angle": 15}}');
    assert.equal(state, null);
    assert.equal(problems.length, 1);
  });
});
