// Fixed cases for the background grid math.
//
// Every expected value here is worked out by hand from the definitions rather
// than captured from a run of the code. What they pin down is the property the
// whole thing rests on: the two vectors found step from one node of the
// lattice's shadow to the next, so that every lattice point lands on a node and
// none falls between the lines.
//
// The bcc case is the one that tells the two candidate answers apart. Looking
// at body-centered cubic down a cube axis, the cube face is a lattice plane and
// its vectors are perpendicular to the view, but the body-centered point sits
// at the middle of every square of it -- so the vectors of the plane are not
// the answer, and the finer net they miss is.

import {describe, it} from "node:test";
import assert from "node:assert/strict";

import {
  backgroundGridLines,
  formatIndices,
  inLatticeIndices,
  makeBackgroundGrid,
} from "./backgroundGrid.ts";
import type {BackgroundGrid, Indices} from "./backgroundGrid.ts";
import type {ViewAxes} from "./viewAxes.ts";

const A = 4.0;

// Rows a, b, c, as the prim geometry payload holds them.
const CUBIC = [
  [A, 0.0, 0.0],
  [0.0, A, 0.0],
  [0.0, 0.0, A],
];

// Face-centered cubic, primitive: the three face diagonals of a cube of side A.
const FCC = [
  [0.0, A / 2, A / 2],
  [A / 2, 0.0, A / 2],
  [A / 2, A / 2, 0.0],
];

// Body-centered cubic, primitive: three half body diagonals. a1 + a2 is the
// cube's x_3 axis, which is what the bcc cases look along.
const BCC = [
  [-A / 2, A / 2, A / 2],
  [A / 2, -A / 2, A / 2],
  [A / 2, A / 2, -A / 2],
];

// Hexagonal, a = 3 and c = 5, as in the view axes tests.
const HEX = [
  [3.0, 0.0, 0.0],
  [-1.5, (3.0 * Math.sqrt(3)) / 2, 0.0],
  [0.0, 0.0, 5.0],
];

const X3: [number, number, number] = [0.0, 0.0, 1.0];

function unit(v: number[]): [number, number, number] {
  const length = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / length, v[1] / length, v[2] / length];
}

function norm(v: number[]): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function dot(u: number[], v: number[]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

// A lattice vector, from its indices and the lattice's vectors as rows.
function cartesian(vectors: number[][], n: number[]): number[] {
  return [0, 1, 2].map(
    (d) => n[0] * vectors[0][d] + n[1] * vectors[1][d] + n[2] * vectors[2][d],
  );
}

function cross(u: number[], v: number[]): [number, number, number] {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

// Axes looking along a direction, with the two on screen picked only to be
// perpendicular to it: what the cases that are not about the screen use.
function looking(b3: number[]): ViewAxes {
  const axis = unit(b3);
  const other = Math.abs(axis[2]) > 0.9 ? [0.0, 1.0, 0.0] : [0.0, 0.0, 1.0];
  const b1 = unit(cross(other, axis));
  return {b1, b2: unit(cross(axis, b1)), b3: axis};
}

// The area of the cell the two shadows make on screen, which is what says how
// fine the grid is.
function shadowArea(u: number[], v: number[]): number {
  return norm([
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ]);
}

function close(actual: number, expected: number, tol = 1e-9): void {
  assert.ok(
    Math.abs(actual - expected) < tol,
    `${actual} is not within ${tol} of ${expected}`,
  );
}

// The volume of a cell, from its vectors as rows.
function volume(vectors: number[][]): number {
  const [a, b, c] = vectors;
  return Math.abs(
    dot(a, [
      b[1] * c[2] - b[2] * c[1],
      b[2] * c[0] - b[0] * c[2],
      b[0] * c[1] - b[1] * c[0],
    ]),
  );
}

// Every property a grid must have, whatever lattice or rule it came from: the
// shadows are perpendicular to the view, and the cell they make holds as many
// lattice points as the grid says it does -- cell volume over the row's length
// is the area one lattice point has on screen.
//
// Right-handedness is checked for the grids that are free to be turned over,
// which is every one but a pair asked for by name.
function checkGrid(
  vectors: number[][],
  viewAxis: number[],
  grid: BackgroundGrid,
): void {
  const axis = unit(viewAxis);
  const cart = (n: Indices) => [0, 1, 2].map(
    (d) => n[0] * vectors[0][d] + n[1] * vectors[1][d] + n[2] * vectors[2][d],
  );

  // The row really is along the view.
  const row = cart(grid.axis);
  close(dot(row, axis) / norm(row), 1.0);

  for (const [i, v] of grid.vectors.entries()) {
    // The shadow is the vector with the part along the view taken away.
    const expected = cart(v).map((x, d) => x - dot(cart(v), axis) * axis[d]);
    for (let d = 0; d < 3; d++) {
      close(grid.shadows[i][d], expected[d], 1e-9 * norm(row));
    }
    close(dot(grid.shadows[i], axis), 0.0, 1e-9 * norm(row));
  }

  const [s1, s2] = grid.shadows;
  if (grid.cell !== "chosen") {
    assert.ok(
      dot(cross(s1, s2), axis) > 0,
      "the two shadows are not right-handed",
    );
  }

  close(
    shadowArea(s1, s2),
    (grid.multiplicity * volume(vectors)) / norm(row),
    1e-9 * volume(vectors),
  );
}

describe("makeBackgroundGrid", () => {
  it("takes the cell's own vectors, looking down a cubic axis", () => {
    const {grid, error} = makeBackgroundGrid(CUBIC, looking(X3), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [0, 0, 1]);
    assert.deepEqual(grid.vectors, [
      [1, 0, 0],
      [0, 1, 0],
    ]);
    assert.deepEqual(grid.shadows[0], [A, 0.0, 0.0]);
    assert.deepEqual(grid.shadows[1], [0.0, A, 0.0]);
    checkGrid(CUBIC, X3, grid);
  });

  it("takes a face diagonal and a cell vector, looking down a cubic [1 1 0]", () => {
    // The cell vectors perpendicular to the view are c and the face diagonal
    // a - b, which is the shorter of the two on screen: A/sqrt(2) against A.
    const view = unit([1, 1, 0]);
    const {grid, error} = makeBackgroundGrid(CUBIC, looking(view), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [1, 1, 0]);
    close(norm(grid.shadows[0]), A / Math.SQRT2);
    close(norm(grid.shadows[1]), A);
    checkGrid(CUBIC, view, grid);
  });

  it("sees all three close-packed layers, looking down fcc [1 1 1]", () => {
    // The row is a1 + a2 + a3, the cube's body diagonal. The shadows make a
    // triangular net of side A/sqrt(6) -- three times as fine as any one
    // close-packed plane, because the A, B and C layers each land in it.
    const view = unit([1, 1, 1]);
    const {grid, error} = makeBackgroundGrid(FCC, looking(view), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [1, 1, 1]);
    assert.deepEqual(grid.vectors, [
      [1, 0, 0],
      [0, 1, 0],
    ]);
    close(norm(grid.shadows[0]), A / Math.sqrt(6));
    close(norm(grid.shadows[1]), A / Math.sqrt(6));
    checkGrid(FCC, view, grid);
  });

  it("finds the net the body-centered point is on, looking down bcc x_3", () => {
    // The cube face is a lattice plane, with a square net of side A. The
    // answer is the finer net that also holds the body-centered point: a
    // square net of side A/sqrt(2), turned 45 degrees, half the area.
    const {grid, error} = makeBackgroundGrid(BCC, looking(X3), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [1, 1, 0]);
    close(norm(grid.shadows[0]), A / Math.SQRT2);
    close(norm(grid.shadows[1]), A / Math.SQRT2);
    close(dot(grid.shadows[0], grid.shadows[1]), 0.0, 1e-12);
    close(shadowArea(grid.shadows[0], grid.shadows[1]), (A * A) / 2);
    checkGrid(BCC, X3, grid);
  });

  it("takes a1 and a2, looking down the hexagonal c axis", () => {
    const {grid, error} = makeBackgroundGrid(HEX, looking(X3), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [0, 0, 1]);
    assert.deepEqual(grid.vectors, [
      [1, 0, 0],
      [0, 1, 0],
    ]);
    checkGrid(HEX, X3, grid);
  });

  it("works from a supercell as readily as from the prim", () => {
    // Two by two by two of the cubic cell, looked at down a cube axis: the
    // same answer at twice the spacing, in the supercell's own indices.
    const supercell = CUBIC.map((v) => v.map((x) => 2.0 * x));
    const {grid, error} = makeBackgroundGrid(supercell, looking(X3), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [0, 0, 1]);
    assert.deepEqual(grid.vectors, [
      [1, 0, 0],
      [0, 1, 0],
    ]);
    close(norm(grid.shadows[0]), 2.0 * A);
    checkGrid(supercell, X3, grid);
  });

  it("finds a row of high but reachable indices", () => {
    const view = unit([1, 2, 3]);
    const {grid, error} = makeBackgroundGrid(CUBIC, looking(view), "finest");
    assert.equal(error, null);
    assert.ok(grid);
    assert.deepEqual(grid.axis, [1, 2, 3]);
    checkGrid(CUBIC, view, grid);
  });

  it("draws nothing when the view is not along a row", () => {
    const {grid, error} = makeBackgroundGrid(CUBIC, looking(unit([1.0, 0.63, 0.29])), "finest");
    assert.equal(grid, null);
    assert.ok(error && error.includes("row of lattice points"));
  });

  it("draws nothing when the row would be a very long one", () => {
    const {grid, error} = makeBackgroundGrid(CUBIC, looking(unit([13, 17, 19])), "finest");
    assert.equal(grid, null);
    assert.ok(error);
  });

  it("keeps the grid within a hair of the row, and drops it beyond that", () => {
    // What the tolerance is for is the camera placing itself, not a view
    // aimed by eye: a hundredth of a degree is kept and a tenth is not.
    const radians = (degrees: number) => (degrees * Math.PI) / 180.0;
    const tilted = (degrees: number) =>
      unit([Math.sin(radians(degrees)), 0.0, Math.cos(radians(degrees))]);

    assert.ok(makeBackgroundGrid(CUBIC, looking(tilted(0.01)), "finest").grid);
    assert.equal(makeBackgroundGrid(CUBIC, looking(tilted(0.1)), "finest").grid, null);
  });

  it("names the row toward the viewer, not away from it", () => {
    const {grid} = makeBackgroundGrid(CUBIC, looking([0.0, 0.0, -1.0]), "finest");
    assert.ok(grid);
    assert.deepEqual(grid.axis, [0, 0, -1]);
    checkGrid(CUBIC, [0.0, 0.0, -1.0], grid);
  });
});

describe("inLatticeIndices", () => {
  it("says a supercell vector in terms of the prim's", () => {
    const supercell = CUBIC.map((v) => v.map((x) => 2.0 * x));
    assert.deepEqual(inLatticeIndices(supercell, CUBIC, [1, 0, 0]), [2, 0, 0]);
    assert.deepEqual(inLatticeIndices(supercell, CUBIC, [0, 1, -1]), [0, 2, -2]);
  });

  it("says an fcc vector in terms of the cubic cell it sits in", () => {
    // a1 = (0, A/2, A/2) is half of b + c of the cube, which is not a vector
    // of the cube's lattice at all. The cube's own x axis is a2 + a3 - a1.
    assert.equal(inLatticeIndices(FCC, CUBIC, [1, 0, 0]), null);
    assert.deepEqual(inLatticeIndices(FCC, CUBIC, [-1, 1, 1]), [1, 0, 0]);
  });
});

describe("makeBackgroundGrid, along the view axes", () => {
  // SiGe_o is fcc with a = 5.6. Looking down the cubic [1 -1 0] with b1 along
  // the cubic [1 1 0] and b2 along its x_3 is the view the prim view lands in
  // when those two axes are set in Cartesian coordinates.
  const SIGE = [
    [0.0, 2.8, 2.8],
    [2.8, 0.0, 2.8],
    [2.8, 2.8, 0.0],
  ];
  const SIGE_AXES: ViewAxes = {
    b1: unit([1, 1, 0]),
    b2: [0.0, 0.0, 1.0],
    b3: unit([1, -1, 0]),
  };

  it("squares the grid up with the screen, at the price of a centered cell", () => {
    // a3 = (2.8, 2.8, 0) runs along b1, and a1 + a2 - a3 = (0, 0, 5.6) along
    // b2. Their cell is the upright rectangle, with one more lattice point at
    // its middle -- the shadow of the cell's own corner is not the only one it
    // holds.
    const {grid, error} = makeBackgroundGrid(SIGE, SIGE_AXES, "axes");
    assert.equal(error, null);
    assert.ok(grid);
    assert.equal(grid.cell, "axes");
    assert.deepEqual(grid.axis, [-1, 1, 0]);
    assert.deepEqual(grid.vectors, [
      [0, 0, 1],
      [1, 1, -1],
    ]);
    close(norm(grid.shadows[0]), 5.6 / Math.SQRT2);
    close(norm(grid.shadows[1]), 5.6);
    assert.equal(grid.multiplicity, 2);
    checkGrid(SIGE, SIGE_AXES.b3, grid);
  });

  it("takes the rhombus instead when the finest is asked for", () => {
    // The same view, and the primitive cell of the same pattern: shorter
    // vectors, holding one lattice point, lying across the screen rather than
    // square with it.
    const {grid} = makeBackgroundGrid(SIGE, SIGE_AXES, "finest");
    assert.ok(grid);
    assert.equal(grid.cell, "finest");
    assert.equal(grid.multiplicity, 1);
    for (const shadow of grid.shadows) {
      // Along neither screen axis: that is the complaint the "axes" cell
      // answers.
      assert.ok(Math.abs(dot(unit(shadow), SIGE_AXES.b1)) > 0.1);
      assert.ok(Math.abs(dot(unit(shadow), SIGE_AXES.b2)) > 0.1);
    }
    checkGrid(SIGE, SIGE_AXES.b3, grid);
  });

  it("lines up with the screen and stays finest where it can do both", () => {
    const axes: ViewAxes = {b1: [1, 0, 0], b2: [0, 1, 0], b3: X3};
    const {grid} = makeBackgroundGrid(CUBIC, axes, "axes");
    assert.ok(grid);
    assert.equal(grid.cell, "axes");
    assert.deepEqual(grid.vectors, [
      [1, 0, 0],
      [0, 1, 0],
    ]);
    assert.equal(grid.multiplicity, 1);
  });

  it("lines up with the one screen axis the crystal has a row along", () => {
    // Orthorhombic with b longer than a by the fourth root of two, looked at
    // down c with b1 along [1 1 0]. Nothing runs along b2, which is
    // perpendicular to that: a lattice vector would have to be sqrt(2) steps
    // of a to every step of b.
    //
    // Half aligned is better than not at all: one family of lines runs square
    // with the screen, and the other is the shortest vector that still steps
    // between neighboring lattice points, so no lattice point is missed.
    const side = Math.pow(2.0, 0.25);
    const ORTHO = [
      [1.0, 0.0, 0.0],
      [0.0, side, 0.0],
      [0.0, 0.0, 1.0],
    ];
    const axes: ViewAxes = {
      b1: unit([1, side, 0]),
      b2: unit([-side, 1, 0]),
      b3: X3,
    };

    const {grid} = makeBackgroundGrid(ORTHO, axes, "axes");
    assert.ok(grid);
    assert.equal(grid.cell, "axes");
    close(dot(unit(grid.shadows[0]), axes.b1), 1.0, 1e-9);
    assert.ok(Math.abs(dot(unit(grid.shadows[1]), axes.b2)) < 0.99);
    assert.equal(grid.multiplicity, 1);
    checkGrid(ORTHO, X3, grid);
  });

  it("takes the axes of the lattice plane, not the shortest shadows", () => {
    // The same crystal looked down the cubic x axis, with b1 along the cubic y
    // and b2 along its z. The vectors lying in that plane along those two are
    // a1 - a2 + a3 = (0, 5.6, 0) and a1 + a2 - a3 = (0, 0, 5.6) -- the cube's
    // own axes.
    //
    // a3 casts a shadow along b1 half as long as the first of those, so the
    // finest grid is twice as fine in each direction. What is wanted here is
    // the plane's own axes, and the four lattice points to a cell that go with
    // them.
    const axes: ViewAxes = {b1: [0, 1, 0], b2: [0, 0, 1], b3: [1, 0, 0]};
    const {grid} = makeBackgroundGrid(SIGE, axes, "axes");
    assert.ok(grid);
    assert.equal(grid.cell, "axes");
    assert.deepEqual(grid.axis, [-1, 1, 1]);
    assert.deepEqual(grid.vectors, [
      [1, -1, 1],
      [1, 1, -1],
    ]);
    close(norm(grid.shadows[0]), 5.6);
    close(norm(grid.shadows[1]), 5.6);
    assert.equal(grid.multiplicity, 4);

    // Each lies in the plane of the screen: none of it runs along the view.
    for (const v of grid.vectors) {
      close(dot(cartesian(SIGE, v), axes.b3), 0.0, 1e-12);
    }
    checkGrid(SIGE, axes.b3, grid);
  });

  it("falls back to a shadow along an axis the plane has no vector along", () => {
    // Sheared by an irrational amount, so that looking along a the plane of the
    // screen holds b but nothing along c: such a vector would have to be
    // sqrt(2) steps of a to every step of c.
    const SHEARED = [
      [1.0, 0.0, 0.0],
      [0.0, 1.0, 0.0],
      [Math.SQRT1_2, 0.0, 1.0],
    ];
    const axes: ViewAxes = {b1: [0, 1, 0], b2: [0, 0, 1], b3: [1, 0, 0]};
    const {grid} = makeBackgroundGrid(SHEARED, axes, "axes");
    assert.ok(grid);
    assert.equal(grid.cell, "axes");
    assert.deepEqual(grid.axis, [1, 0, 0]);

    // b lies in the plane; nothing does along b2, so the shortest shadow
    // running that way stands in, and it leans into the screen.
    close(dot(cartesian(SHEARED, grid.vectors[0]), axes.b3), 0.0, 1e-12);
    assert.ok(
      Math.abs(dot(cartesian(SHEARED, grid.vectors[1]), axes.b3)) > 0.1,
    );
    for (const [i, expected] of [[0, 1, 0], [0, 0, 1]].entries()) {
      for (let d = 0; d < 3; d++) {
        close(grid.shadows[i][d], expected[d]);
      }
    }
    assert.equal(grid.multiplicity, 1);
    checkGrid(SHEARED, axes.b3, grid);
  });

  it("falls back to the finest when the screen axes are not in the crystal", () => {
    // The same view turned in the plane of the screen by 30 degrees, where
    // neither b1 nor b2 is a direction in the lattice any more.
    const turn = Math.PI / 6.0;
    const axes: ViewAxes = {
      b1: [Math.cos(turn), Math.sin(turn), 0.0],
      b2: [-Math.sin(turn), Math.cos(turn), 0.0],
      b3: X3,
    };
    const {grid, error} = makeBackgroundGrid(CUBIC, axes, "axes");
    assert.equal(error, null);
    assert.ok(grid);
    assert.equal(grid.cell, "finest");
    assert.equal(grid.multiplicity, 1);
    checkGrid(CUBIC, X3, grid);
  });
});

describe("makeBackgroundGrid, from chosen vectors", () => {
  const AXES: ViewAxes = {b1: [1, 0, 0], b2: [0, 1, 0], b3: X3};

  it("draws what it is given, and counts what that steps over", () => {
    const {grid, error} = makeBackgroundGrid(CUBIC, AXES, "chosen", [
      [2, 0, 0],
      [0, 1, 0],
    ]);
    assert.equal(error, null);
    assert.ok(grid);
    assert.equal(grid.cell, "chosen");
    assert.deepEqual(grid.vectors, [
      [2, 0, 0],
      [0, 1, 0],
    ]);
    assert.equal(grid.multiplicity, 2);
    checkGrid(CUBIC, X3, grid);
  });

  it("leaves a pair given the other way about as it was given", () => {
    const {grid} = makeBackgroundGrid(CUBIC, AXES, "chosen", [
      [0, 1, 0],
      [1, 0, 0],
    ]);
    assert.ok(grid);
    assert.deepEqual(grid.vectors, [
      [0, 1, 0],
      [1, 0, 0],
    ]);
  });

  it("says what is wrong with a pair it cannot draw", () => {
    const along = makeBackgroundGrid(CUBIC, AXES, "chosen", [
      [0, 0, 1],
      [1, 0, 0],
    ]);
    assert.equal(along.grid, null);
    assert.ok(along.error?.includes("along the view"));

    const parallel = makeBackgroundGrid(CUBIC, AXES, "chosen", [
      [1, 0, 0],
      [2, 0, 1],
    ]);
    assert.equal(parallel.grid, null);
    assert.ok(parallel.error?.includes("parallel"));

    const missing = makeBackgroundGrid(CUBIC, AXES, "chosen", null);
    assert.equal(missing.grid, null);
    assert.ok(missing.error?.includes("lattice vectors"));
  });
});

describe("backgroundGridLines", () => {
  // A block from the origin to (10, 10, 10), looked at down x_3, with a grid
  // of unit squares in the x_1 x_2 plane.
  const BOUNDS = {min: [0.0, 0.0, 0.0], max: [10.0, 10.0, 10.0]};
  const SHADOWS = [
    [1.0, 0.0, 0.0],
    [0.0, 1.0, 0.0],
  ];

  it("draws two families of lines, flat and behind the block", () => {
    const lines = backgroundGridLines(SHADOWS, X3, BOUNDS, 20000);
    assert.ok(lines.length > 0);
    assert.equal(lines.length % 2, 0);

    // Every endpoint is at the same depth, and that depth is past the far side
    // of the block -- which, since x_3 points at the viewer, is below its
    // smallest x_3.
    const depth = lines[0][2];
    assert.ok(depth < BOUNDS.min[2]);
    for (const point of lines) {
      close(point[2], depth);
    }

    // One family runs along each shadow.
    const along = new Set<string>();
    for (let i = 0; i < lines.length; i += 2) {
      const run = [0, 1, 2].map((d) => lines[i + 1][d] - lines[i][d]);
      along.add(Math.abs(run[0]) > Math.abs(run[1]) ? "first" : "second");
    }
    assert.deepEqual([...along].sort(), ["first", "second"]);
  });

  it("runs the lines past the block on every side", () => {
    const lines = backgroundGridLines(SHADOWS, X3, BOUNDS, 20000);
    const extent = (d: number) => ({
      low: Math.min(...lines.map((point) => point[d])),
      high: Math.max(...lines.map((point) => point[d])),
    });
    for (const d of [0, 1]) {
      assert.ok(extent(d).low < BOUNDS.min[d]);
      assert.ok(extent(d).high > BOUNDS.max[d]);
    }
  });

  it("covers a block that the grid's own directions are turned against", () => {
    // The grid drawn at 45 degrees to the box it has to cover: the corners of
    // the box are what the extent is taken from, not its sides.
    const turned = [
      [Math.SQRT1_2, Math.SQRT1_2, 0.0],
      [-Math.SQRT1_2, Math.SQRT1_2, 0.0],
    ];
    const lines = backgroundGridLines(turned, X3, BOUNDS, 20000);
    assert.ok(lines.length > 0);

    for (const d of [0, 1]) {
      assert.ok(Math.min(...lines.map((point) => point[d])) < BOUNDS.min[d]);
      assert.ok(Math.max(...lines.map((point) => point[d])) > BOUNDS.max[d]);
    }
  });

  it("draws nothing at all rather than a grid too fine to read", () => {
    assert.deepEqual(backgroundGridLines(SHADOWS, X3, BOUNDS, 4), []);
    assert.deepEqual(backgroundGridLines(SHADOWS, X3, null, 20000), []);
  });
});

describe("formatIndices", () => {
  it("writes indices the way a crystallographer does", () => {
    assert.equal(formatIndices([1, -1, 0]), "[1 -1 0]");
  });
});
