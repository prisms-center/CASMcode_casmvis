// The view axes math, checked against the implementation it was ported from.
//
// `src/lib/viewAxes.ts` is a port of the "Projection Axes" controls of the
// Bokeh prim view, `casm.project.plot._ViewControl` in CASMcode_project. This
// runs a sweep of input through both and compares: `tools/view_axes_reference.py`
// drives the real `ViewControl`, so what the port is held to is that code as it
// stands, not a copy of it that would quietly drift.
//
// The fixed cases in `viewAxes.test.ts` say what the answers should be from
// first principles, and do not need python. This file says the two agree.
//
// Requires python with casm-project installed, which casm-vis needs anyway --
// every view in it is drawn from data a CASM project server sends. Set
// CASMVIS_PYTHON to choose the interpreter.

import {before, describe, it} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

import type {ViewAxesMode, ViewAxesOrder} from "./viewAxes.ts";
import {
  VIEW_AXES_ORDERS,
  fromCartesian,
  invert,
  latticeMatrix,
  makeViewAxes,
  rotateViewAxes,
  scaleToIntIfPossible,
  toCartesian,
} from "./viewAxes.ts";

const SCRIPT = fileURLToPath(
  new URL("../../tools/view_axes_reference.py", import.meta.url),
);
const PYTHON = process.env.CASMVIS_PYTHON ?? "python";

// Lattice vectors as rows a, b, c, as the prim geometry payload holds them: a
// hexagonal lattice, where Miller-Bravais indices mean something, and a
// triclinic one, which shares none of its right angles.
const LATTICES: Record<string, number[][]> = {
  hexagonal: [
    [3.0, 0.0, 0.0],
    [-1.5, 2.598076211353316, 0.0],
    [0.0, 0.0, 5.0],
  ],
  triclinic: [
    [4.0, 0.0, 0.0],
    [0.7, 3.3, 0.0],
    [0.4, -0.9, 6.1],
  ],
};

// The modes the Bokeh view has, which are the ones there is a reference for.
//
// The react view's other two, `frac_unit` and `frac_supercell`, are `frac_prim`
// against the unit cell's or the supercell's lattice instead of the prim's --
// the same arithmetic, differing only in the lattice handed in, which the
// sweep over two lattices below already covers. There is nothing in
// `casm.project.plot` to hold them to: the Bokeh view sets its axes from the
// prim alone.
type ReferenceMode = Extract<
  ViewAxesMode,
  "frac_prim" | "cart" | "miller_bravais"
>;

// What `projaxes_input_mode` calls each of them on the python side.
const PYTHON_MODES: Record<ReferenceMode, string> = {
  frac_prim: "frac",
  cart: "cart",
  miller_bravais: "miller_bravais",
};

// Directions to set the axes from: low index ones, a couple of higher index
// ones, and one that cannot be reduced to whole indices, which the readout
// has to handle as well.
const INPUTS: Record<ReferenceMode, number[][]> = {
  cart: [
    [1, 0, 0],
    [0, 0, 1],
    [1, 1, 0],
    [-2, 1, 3],
    [0, 1, -1],
    [1, 0.37, 0.11],
  ],
  frac_prim: [
    [1, 0, 0],
    [0, 0, 1],
    [1, 1, 0],
    [2, -1, 1],
    [1, 1, 1],
    [0.7, 0.13, 1],
  ],
  miller_bravais: [
    [2, -1, -1, 0],
    [0, 0, 0, 1],
    [1, 1, -2, 0],
    [1, 0, -1, 2],
    [-1, 2, -1, 3],
    [1, 0.31, -1.31, 0.6],
  ],
};

// Input no axes can be built from. About the axes rather than the
// coordinates, so one mode and one order covers it.
const DEGENERATE: number[][][] = [
  [
    [0, 0, 0],
    [0, 0, 1],
  ],
  [
    [1, 0, 0],
    [0, 0, 0],
  ],
  [
    [1, 0, 0],
    [-2, 0, 0],
  ],
  [
    [0, 1, 1],
    [0, 2, 2],
  ],
];

interface Case {
  lattice: string;
  mode: ReferenceMode;
  order: ViewAxesOrder;
  first: number[];
  second: number[];
}

interface Result {
  axes: number[][] | null;
  shown: number[][] | null;
  error: string | null;
}

interface Rotation {
  axes: number[][];
  about: number;
  angle: number;
}

// Turns to compare: every axis, angles of both signs, and a couple that are
// neither square nor small, from axes that lie along no coordinate direction.
function makeRotations(): Rotation[] {
  const start = makeViewAxes([1, 2, 3], [-2, 1, 0.5], "b1, b2").axes!;
  const square = makeViewAxes([1, 0, 0], [0, 0, 1], "b1, b2").axes!;

  const rotations: Rotation[] = [];
  for (const axes of [start, square]) {
    for (const about of [1, 2, 3]) {
      for (const angle of [10, -10, 1, 90, -90, 137.5, 360]) {
        rotations.push({axes: [axes.b1, axes.b2, axes.b3], about, angle});
      }
    }
  }
  return rotations;
}

function makeCases(): Case[] {
  const cases: Case[] = [];
  for (const lattice of Object.keys(LATTICES)) {
    for (const mode of Object.keys(INPUTS) as ReferenceMode[]) {
      for (const order of Object.keys(VIEW_AXES_ORDERS) as ViewAxesOrder[]) {
        const inputs = INPUTS[mode];
        for (let i = 0; i < inputs.length; i++) {
          for (let j = 0; j < inputs.length; j++) {
            if (i === j) {
              continue;
            }
            cases.push({lattice, mode, order, first: inputs[i], second: inputs[j]});
          }
        }
      }
    }
    for (const [first, second] of DEGENERATE) {
      cases.push({lattice, mode: "cart", order: "b1, b2", first, second});
    }
  }
  return cases;
}

// What the port makes of a case: the same path the view and its readout take.
function evaluate(testCase: Case): Result {
  const L = latticeMatrix(LATTICES[testCase.lattice]);
  const L_inv = invert(L)!;

  const {axes, error} = makeViewAxes(
    toCartesian(testCase.first, testCase.mode, L),
    toCartesian(testCase.second, testCase.mode, L),
    testCase.order,
  );
  if (axes === null) {
    return {axes: null, shown: null, error};
  }
  return {
    axes: [axes.b1, axes.b2, axes.b3],
    shown: [axes.b1, axes.b2, axes.b3].map((b) =>
      scaleToIntIfPossible(fromCartesian(b, testCase.mode, L_inv)),
    ),
    error: null,
  };
}

function describeCase(testCase: Case): string {
  return (
    `${testCase.lattice}, ${testCase.mode}, "${testCase.order}", ` +
    `first [${testCase.first}], second [${testCase.second}]`
  );
}

describe("the view axes math against casm.project.plot", () => {
  const cases = makeCases();
  const rotations = makeRotations();
  let version = "unknown";
  let reference: Result[] = [];
  let referenceRotated: number[][][] = [];

  before(() => {
    const run = spawnSync(PYTHON, [SCRIPT], {
      // Under the names the Bokeh view gives the modes, which is what
      // `projaxes_input_mode` takes.
      input: JSON.stringify({
        lattices: LATTICES,
        cases: cases.map((testCase) => ({
          ...testCase,
          mode: PYTHON_MODES[testCase.mode],
        })),
        rotations,
      }),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });

    if (run.error || run.status !== 0) {
      const reason = run.error ? run.error.message : run.stderr;
      assert.fail(
        `Could not run the reference implementation.\n\n` +
          `  ${PYTHON} ${SCRIPT}\n\n` +
          `It needs python with casm-project installed; set CASMVIS_PYTHON to ` +
          `choose the interpreter.\n\n${reason}`,
      );
    }

    const response = JSON.parse(run.stdout);
    version = response.casm_project_version;
    reference = response.results;
    referenceRotated = response.rotated;
    assert.equal(reference.length, cases.length);
    assert.equal(referenceRotated.length, rotations.length);
  });

  it("agrees on the axes", (t) => {
    t.diagnostic(`${cases.length} cases, casm-project ${version}`);

    for (let i = 0; i < cases.length; i++) {
      const expected = reference[i];
      const actual = evaluate(cases[i]);
      const where = describeCase(cases[i]);

      if (expected.axes === null) {
        assert.equal(actual.axes, null, `${where}: expected no axes`);
        assert.ok(actual.error, `${where}: expected an error`);
        continue;
      }
      assert.notEqual(actual.axes, null, `${where}: ${actual.error}`);

      for (let b = 0; b < 3; b++) {
        for (let d = 0; d < 3; d++) {
          assert.ok(
            Math.abs(actual.axes![b][d] - expected.axes[b][d]) < 1e-10,
            `${where}: b${b + 1}[${d}] ${actual.axes![b][d]} != ` +
              `${expected.axes[b][d]}`,
          );
        }
      }
    }
  });

  it("agrees on which way a turn goes, and how far", () => {
    for (let i = 0; i < rotations.length; i++) {
      const {axes, about, angle} = rotations[i];
      const expected = referenceRotated[i];
      const actual = rotateViewAxes(
        {
          b1: axes[0] as [number, number, number],
          b2: axes[1] as [number, number, number],
          b3: axes[2] as [number, number, number],
        },
        about,
        angle,
      );
      const where = `b${about} by ${angle} degrees`;

      for (const [b, got] of [actual.b1, actual.b2, actual.b3].entries()) {
        for (let d = 0; d < 3; d++) {
          assert.ok(
            Math.abs(got[d] - expected[b][d]) < 1e-10,
            `${where}: b${b + 1}[${d}] ${got[d]} != ${expected[b][d]}`,
          );
        }
      }
    }
  });

  it("agrees on the axes shown in the readout", () => {
    for (let i = 0; i < cases.length; i++) {
      const expected = reference[i];
      if (expected.shown === null) {
        continue;
      }
      const actual = evaluate(cases[i]).shown!;
      const where = describeCase(cases[i]);

      for (let b = 0; b < 3; b++) {
        assert.equal(actual[b].length, expected.shown[b].length, where);
        for (let d = 0; d < actual[b].length; d++) {
          // Loose next to the axes themselves: the reference leaves whole
          // indices as the floats they came out as, where the port rounds
          // them, and its own test for "whole" allows 1e-5.
          assert.ok(
            Math.abs(actual[b][d] - expected.shown[b][d]) < 1e-4,
            `${where}: b${b + 1} shown [${actual[b]}] != ` +
              `[${expected.shown[b]}]`,
          );
        }
      }
    }
  });
});
