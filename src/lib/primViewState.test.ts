// Fixed cases for the settings text.
//
// What matters about it is that a view written out comes back the same view,
// that a text written by hand is read as far as it makes sense and refused
// where it does not, and that a refusal says what to fix.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  PRIM_VIEW_STATE_VERSION,
  formatPrimViewState,
  parsePrimViewState,
} from "./primViewState.ts";
import type {PrimViewState} from "./primViewState.ts";

// A view with every group set to something other than its default, so that a
// round trip that dropped a field would show.
const STATE: PrimViewState = {
  project: "FCC_binary_vacancy_o",
  highlighting: {key: "asymmetric_unit", value: "s1"},
  markers: {scale: 0.75, unhighlighted_scale: 0.4, outline_width: 0.2},
  supercell: {
    prim_to_unit: [
      [1, 1, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    prim_to_super: [
      [2, 2, 0],
      [0, 2, 0],
      [0, 0, 2],
    ],
  },
  symmetry: {operation: 13, hold_camera: true, show_element: false},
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
  applied: null,
  view: {
    axes: {b1: [1, 0, 0], b2: [0, 1, 0], b3: [0, 0, 1]},
    target: [1, 1, 1],
    height: 12.5,
  },
};

describe("the settings text", () => {
  it("comes back as it went out", () => {
    const {state, problems} = parsePrimViewState(
      formatPrimViewState(STATE),
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state, STATE);
  });

  it("writes the prim for a reader, and does not read it back", () => {
    const lattice = [
      [0, 2, 2],
      [2, 0, 2],
      [2, 2, 0],
    ];
    const text = formatPrimViewState({...STATE, prim: {lattice_vectors: lattice}});
    assert.deepEqual(JSON.parse(text).prim.lattice_vectors, lattice);
    assert.equal(parsePrimViewState(text).state?.prim, undefined);
  });

  it("says which version wrote it", () => {
    const written = JSON.parse(formatPrimViewState(STATE));
    assert.equal(written.version, PRIM_VIEW_STATE_VERSION);
  });

  it("keeps a row of numbers on one line, to be read", () => {
    const text = formatPrimViewState(STATE);
    assert.ok(text.includes("[1, 1, 0],"), text);
    assert.ok(text.includes('"b3": [0, 0, 1]'), text);
  });

  it("writes the tail off a camera that has been dragged", () => {
    const text = formatPrimViewState({
      view: {
        axes: {
          b1: [1, 0, 0],
          b2: [0, 4.440892098500626e-16, 0.9999999999999998],
          b3: [0, -0.9999999999999998, 4.440892098500626e-16],
        },
      },
    });
    assert.ok(text.includes('"b2": [0, 0, 1]'), text);
    assert.ok(text.includes('"b3": [0, -1, 0]'), text);
  });

  it("reads a fragment as the settings it names and no others", () => {
    const {state, problems} = parsePrimViewState(
      '{"view_options": {"projection": "orthographic"}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state, {view_options: {projection: "orthographic"}});
  });

  it("refuses a choice that is not one of the choices", () => {
    const {state, problems} = parsePrimViewState(
      '{"view_options": {"projection": "ortho"}}',
    );
    assert.equal(state, null);
    assert.equal(problems.length, 1);
    assert.match(problems[0], /view_options\.projection/);
    assert.match(problems[0], /orthographic/);
  });

  it("names every fault, not the first", () => {
    const {state, problems} = parsePrimViewState(
      '{"view_options": {"projection": "ortho", "cell_lines": "cells"},' +
        ' "markers": {"scale": 12}}',
    );
    assert.equal(state, null);
    assert.equal(problems.length, 3);
  });

  it("refuses a matrix that is not three rows of three whole numbers", () => {
    for (const bad of [
      '{"supercell": {"prim_to_unit": [[1, 0, 0], [0, 1, 0]]}}',
      '{"supercell": {"prim_to_unit": [[1, 0], [0, 1], [0, 0]]}}',
      '{"supercell": {"prim_to_unit": [[1.5, 0, 0], [0, 1, 0], [0, 0, 1]]}}',
      '{"supercell": {"prim_to_unit": "diag(2)"}}',
    ]) {
      const {state, problems} = parsePrimViewState(bad);
      assert.equal(state, null, bad);
      assert.ok(problems.length > 0, bad);
      assert.match(problems[0], /supercell\.prim_to_unit/, bad);
    }
  });

  it("still reads the unit cell and the multiplier a state used to carry", () => {
    const {state, problems} = parsePrimViewState(
      '{"supercell": {"transformation": [[1, 1, 0], [0, 1, 0], [0, 0, 1]],' +
        ' "mult": 2}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state?.supercell, {
      transformation: [
        [1, 1, 0],
        [0, 1, 0],
        [0, 0, 1],
      ],
      mult: 2,
    });
  });

  it("takes two rows for the chosen grid cell, and only two", () => {
    const two = parsePrimViewState(
      '{"background_grid": {"chosen": [[1, 0, 0], [0, 1, 0]]}}',
    );
    assert.deepEqual(two.problems, []);
    const three = parsePrimViewState(
      '{"background_grid": {"chosen": [[1, 0, 0], [0, 1, 0], [0, 0, 1]]}}',
    );
    assert.equal(three.state, null);
  });

  it("holds a number to the range its control offers", () => {
    assert.equal(parsePrimViewState('{"markers": {"scale": 3}}').state !== null, true);
    assert.equal(parsePrimViewState('{"markers": {"scale": 3.5}}').state, null);
    assert.equal(parsePrimViewState('{"supercell": {"mult": 0}}').state, null);
    assert.equal(parsePrimViewState('{"supercell": {"mult": 1.5}}').state, null);
  });

  it("takes the sizes down to zero, which the sliders now reach", () => {
    // No sites at all, and everything but the highlight gone: both are
    // settings rather than degenerate values, so a state that names them has
    // to survive being pasted back in.
    assert.equal(parsePrimViewState('{"markers": {"scale": 0}}').state !== null, true);
    assert.equal(
      parsePrimViewState('{"markers": {"unhighlighted_scale": 0}}').state !== null,
      true,
    );
    assert.equal(parsePrimViewState('{"markers": {"scale": -0.1}}').state, null);
  });

  it("holds the highlight width to its own range", () => {
    assert.equal(
      parsePrimViewState('{"markers": {"outline_width": 0.5}}').state !== null,
      true,
    );
    assert.equal(parsePrimViewState('{"markers": {"outline_width": 0.6}}').state, null);
  });

  it("takes no operation as none chosen", () => {
    const {state, problems} = parsePrimViewState('{"symmetry": {"operation": null}}');
    assert.deepEqual(problems, []);
    assert.deepEqual(state, {symmetry: {operation: null}});
  });

  it("squares up view axes that were typed by hand", () => {
    // b1 is neither a unit vector nor square with b3; b3 is what the view
    // looks from, so it is kept and b1 is put as near as it can be.
    const {state, problems} = parsePrimViewState(
      '{"view": {"axes": {"b1": [2, 0.5, 3], "b3": [0, 0, 1]}}}',
    );
    assert.deepEqual(problems, []);
    const axes = state!.view!.axes!;
    assert.deepEqual(axes.b3, [0, 0, 1]);
    for (const b of [axes.b1, axes.b2, axes.b3]) {
      assert.ok(Math.abs(Math.hypot(b[0], b[1], b[2]) - 1) < 1e-12, `${b}`);
    }
    const dot = (u: number[], v: number[]) =>
      u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    assert.ok(Math.abs(dot(axes.b1, axes.b3)) < 1e-12);
    assert.ok(Math.abs(dot(axes.b1, axes.b2)) < 1e-12);
    // b1 keeps the direction it was asked for, as far as it can: it is what is
    // left of [2, 0.5, 3] with the part along b3 taken away.
    const length = Math.hypot(2, 0.5);
    assert.ok(Math.abs(axes.b1[0] - 2 / length) < 1e-12);
    assert.ok(Math.abs(axes.b1[1] - 0.5 / length) < 1e-12);
  });

  it("takes the applied operations whole, or not at all", () => {
    const applied = {
      rotation: [
        [0, -1, 0],
        [1, 0, 0],
        [0, 0, 1],
      ],
      centering: null,
      travelled: [0, 0, 1.3],
      site_rep: {
        sublattice_after: [0],
        matrix_frac: [
          [0, -1, 0],
          [1, 0, 0],
          [0, 0, 1],
        ],
        tau_frac: [[0, 0, 0]],
      },
      from: {
        transformation: [
          [2, 0, 0],
          [0, 2, 0],
          [0, 0, 2],
        ],
        placement: "supercell",
      },
    };
    const whole = parsePrimViewState(JSON.stringify({applied}));
    assert.deepEqual(whole.problems, []);
    assert.deepEqual(whole.state, {applied});

    // A rotation on its own is a drawing whose atoms and whose readout would
    // disagree; there is nothing here to work the rest out from.
    const part = parsePrimViewState(
      JSON.stringify({applied: {rotation: applied.rotation}}),
    );
    assert.equal(part.state, null);
    assert.match(part.problems[0], /applied: needs/);
  });

  it("takes null for nothing applied, which is not the same as saying nothing", () => {
    const said = parsePrimViewState('{"applied": null}');
    assert.deepEqual(said.problems, []);
    assert.deepEqual(said.state, {applied: null});

    const silent = parsePrimViewState('{"markers": {"scale": 1}}');
    assert.equal(silent.state?.applied, undefined);
  });

  it("refuses a site rep whose lists do not match the basis", () => {
    const {state, problems} = parsePrimViewState(
      JSON.stringify({
        applied: {
          rotation: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
          centering: null,
          travelled: [0, 0, 0],
          site_rep: {
            sublattice_after: [0, 1],
            matrix_frac: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
            tau_frac: [[0, 0, 0]],
          },
          from: {
            transformation: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
            placement: "cell",
          },
        },
      }),
    );
    assert.equal(state, null);
    assert.match(problems[0], /same length/);
  });

  it("takes the pan and the zoom apart from the aim", () => {
    const {state, problems} = parsePrimViewState(
      '{"view": {"target": [1, 2, 3], "height": 8.5}}',
    );
    assert.deepEqual(problems, []);
    assert.deepEqual(state, {view: {target: [1, 2, 3], height: 8.5}});

    // A height of zero takes in nothing at all.
    assert.equal(parsePrimViewState('{"view": {"height": 0}}').state, null);
  });

  it("refuses view axes that name no view", () => {
    const {state, problems} = parsePrimViewState(
      '{"view": {"axes": {"b1": [1, 0, 0], "b3": [2, 0, 0]}}}',
    );
    assert.equal(state, null);
    assert.match(problems[0], /view\.axes/);
  });

  it("refuses text that is not JSON, and JSON that is not a view state", () => {
    assert.match(parsePrimViewState("not json").problems[0], /Not JSON/);
    assert.match(parsePrimViewState("[1, 2, 3]").problems[0], /group of settings/);
    assert.match(parsePrimViewState("  ").problems[0], /empty/);
    assert.match(parsePrimViewState('{"nothing": 1}').problems[0], /Nothing in there/);
    // A version alone is not part of the state either: it says which view
    // wrote the text, and a text with nothing else in it would change nothing.
    assert.match(parsePrimViewState('{"version": 1}').problems[0], /Nothing in there/);
  });
});
