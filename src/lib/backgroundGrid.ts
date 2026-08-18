// The background grid: the shadow a lattice casts on the screen.
//
// A flat grid drawn behind the atoms, in the plane of the screen, whose lines
// run between the places the master grid's lattice points land in the picture.
// The master grid itself is drawn in three dimensions, through and around the
// structure; this is the same lattice seen only as the pattern it makes on a
// backdrop.
//
// It is drawn only when the view looks along a row of lattice points, and that
// restriction is what makes it worth having. Under a parallel projection every
// lattice point of such a row lands in the same place on screen, so a lattice
// that is infinite along the view axis casts a pattern of shadows that repeats
// in only two directions. Every lattice point falls on a node of that pattern,
// and how far back the grid is drawn changes nothing about where its lines are:
// there is no origin to choose. Looking along anything else the shadows never
// repeat -- they fill the screen -- and there is nothing to draw.
//
// Two vectors are wanted, then, and which two is a choice rather than a fact.
// See `BackgroundGridCell` for the three ways of settling it.

import {invert, latticeMatrix, scaleToIntIfPossible} from "./viewAxes.ts";
import type {Matrix3, ViewAxes} from "./viewAxes.ts";

// Whole-number indices of a lattice vector, in the coordinates of whichever
// lattice the grid is drawn from.
export type Indices = [number, number, number];

export type Cartesian = [number, number, number];

// Which two lattice vectors the grid is drawn from.
//
// The pattern on screen is one thing; the cell drawn on it is another, and the
// same pattern has many. It is the choice between a primitive cell and a
// conventional one, made in two dimensions instead of three.
//
// "axes" lays the grid out on the axes the view was set to: the shortest
// lattice vector lying in the plane of the screen along b1, and the shortest
// along b2. Those exist whenever the view axes are directions in the crystal,
// which is what setting or snapping them gives, and a grid squared up with the
// screen is easier to read against than one lying across it.
//
// It is a coarser grid than the pattern of shadows can be, and meant to be: its
// two vectors are axes of the lattice plane the view is facing, not the
// shortest steps between shadows. Looking down a cube axis of fcc it comes out
// as a1 - a2 + a3 and a1 + a2 - a3, the cube's own y and z axes, with four
// lattice points to a cell rather than one. `multiplicity` says how many.
//
// "finest" takes the two shortest instead, which is always a primitive cell of
// the pattern: every lattice point falls on a node and none between. The cell
// can come out as a rhombus lying at an angle to the screen.
//
// "chosen" is whatever two vectors are asked for.
export type BackgroundGridCell = "axes" | "finest" | "chosen";

export const BACKGROUND_GRID_CELL_LABELS: Record<BackgroundGridCell, string> = {
  axes: "Along the view axes",
  finest: "Finest",
  chosen: "Chosen",
};

export interface BackgroundGrid {
  // The row of lattice points the view looks along: the shortest lattice
  // vector parallel to the view axis, pointing toward the viewer.
  axis: Indices;

  // The two lattice vectors whose shadows the grid lines run along.
  //
  // Each is only settled up to adding a multiple of `axis`, which slides a
  // vector along the view axis and leaves its shadow where it was; the ones
  // given are the shortest of those choices.
  vectors: [Indices, Indices];

  // The shadows themselves, in Cartesian coordinates: the directions the grid
  // lines run in, and how far apart they are. Perpendicular to the view axis.
  shadows: [Cartesian, Cartesian];

  // How many lattice points fall on each cell of the grid: one when the cell is
  // a primitive cell of the pattern, and more when the grid steps over nodes
  // that lie between its lines.
  multiplicity: number;

  // Which rule settled the vectors, which is not always the one asked for:
  // there is no grid along the view axes unless they are directions in the
  // crystal, and the finest is what is drawn when they are not.
  cell: BackgroundGridCell;
}

export interface BackgroundGridResult {
  grid: BackgroundGrid | null;

  // Why there is no grid, in the words the view puts under it. Null when there
  // is a grid, or when there is nothing to say -- no lattice yet.
  error: string | null;
}

// How far from a row of lattice points the view may look and still be taken to
// be looking along it, in degrees.
//
// Small, because the view axis is not arrived at by eye: the axes are set or
// snapped to a direction in the crystal, and what is being allowed for here is
// only what the camera loses in placing itself.
const AXIS_ANGLE_TOL = 0.05;

// The largest index the row the view looks along may have. A row with larger
// indices is a longer vector, and a long row casts a fine pattern -- the
// spacing of the nodes goes as the cell volume over the row's length -- so what
// is past this is a grid too fine to read and too dense to draw.
const ROW_INDEX_CUTOFF = 12;

// How far the search for the two shortest vectors reaches, widening until it
// finds them. Three is enough for a low index row, which is what is nearly
// always being looked along.
const SEARCH_LIMITS = [3, 6, 12];

// How far the search along the screen axes reaches, in one go rather than
// widening. The vector lying in the plane can have larger indices than one that
// merely casts its shadow the right way, so a search that stopped as soon as it
// found something would settle for the wrong one; it is a few thousand
// candidates either way, and it runs once per change of view rather than once
// per frame.
const ALIGN_SEARCH_LIMIT = SEARCH_LIMITS[SEARCH_LIMITS.length - 1];

// How far a shadow may lie from a view axis and still be taken to run along
// it, in degrees. As with the row, what is being allowed for is arithmetic and
// not aim: a lattice vector either has a shadow along b1 or it does not.
const ALIGN_ANGLE_TOL = 0.05;

// A shadow shorter than this many times the row's length is the shadow of a
// vector along the row, which is to say no shadow at all.
const SHADOW_FLOOR = 1e-6;

// How close two shadows must be in length to count as the same length, again
// relative to the row's length. Ties are common -- any lattice with symmetry
// about the view axis has them -- and they are settled by the order of the
// search rather than by rounding error.
const SHADOW_TIE = 1e-9;

function norm(v: number[]): number {
  return Math.hypot(v[0], v[1], v[2]);
}

function dot(u: number[], v: number[]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function cross(u: number[], v: number[]): Cartesian {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

function apply(M: Matrix3, v: number[]): Cartesian {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b > 0) {
    [a, b] = [b, a % b];
  }
  return a;
}

// The determinant of the three index triples, taken as the columns of a matrix.
// Whole numbers throughout, so this is exact and can be tested against one.
function determinant(u: Indices, v: Indices, w: Indices): number {
  return (
    u[0] * (v[1] * w[2] - v[2] * w[1]) -
    v[0] * (u[1] * w[2] - u[2] * w[1]) +
    w[0] * (u[1] * v[2] - u[2] * v[1])
  );
}

// What is left of a Cartesian vector once the part along the view axis is
// taken away: where it lands on the screen, measured from where its tail
// lands. `axis` must be a unit vector.
function shadow(v: Cartesian, axis: number[]): Cartesian {
  const along = dot(v, axis);
  return [
    v[0] - along * axis[0],
    v[1] - along * axis[1],
    v[2] - along * axis[2],
  ];
}

// The row of lattice points the view looks along, in the lattice's own
// coordinates, or null if it does not look along one.
//
// The view axis in fractional coordinates is a direction in the lattice like
// any other, and it is a row of lattice points exactly when those three
// numbers are in whole-number ratios. `scaleToIntIfPossible` is what finds
// those ratios, and the angle the result makes with the view axis is what says
// whether to believe them: a direction that is not a row is scaled to whole
// numbers that point somewhere else.
export function viewedAlongRow(
  L: Matrix3,
  L_inv: Matrix3,
  viewAxis: number[],
): Indices | null {
  // Scaled so the largest index is one before anything is rounded. A view axis
  // is a unit Cartesian vector, so in fractional coordinates it is as long as
  // the lattice is small -- and rounding that unscaled would send every index
  // of a large cell to zero. `scaleToIntIfPossible` scales it that way itself
  // when it succeeds, but hands back what it was given when it fails, and it is
  // the failures the angle below has to be able to see.
  const frac = apply(L_inv, viewAxis);
  const largest = Math.max(...frac.map((x) => Math.abs(x)));
  if (largest < 1e-10) {
    return null;
  }
  const scaled = scaleToIntIfPossible(
    frac.map((x) => x / largest),
    ROW_INDEX_CUTOFF,
  );
  const whole = scaled.map((x) => Math.round(x)) as Indices;

  const divisor = whole.reduce(gcd, 0);
  if (divisor === 0) {
    return null;
  }
  const row = whole.map((x) => x / divisor) as Indices;

  // Toward the viewer, since that is the way the view axis points, and the
  // readout should not name the row that runs away behind the screen.
  const cart = apply(L, row);
  const length = norm(cart);
  if (length < 1e-10) {
    return null;
  }
  const cosine = dot(cart, viewAxis) / length;
  if (Math.abs(cosine) < Math.cos((AXIS_ANGLE_TOL * Math.PI) / 180.0)) {
    return null;
  }
  return cosine > 0 ? row : (row.map((x) => -x) as Indices);
}

// Which of two lattice vectors is the better one to name a shadow by: the
// shorter, then the one with the smaller indices, then the one that reads more
// positively.
//
// Only ever asked about vectors casting the same shadow or shadows of the same
// length, so this settles ties and nothing else. A tie is the usual case
// rather than a rare one -- any lattice with symmetry about the row has
// several vectors with equally short shadows -- and what it decides is only
// which of a set of equally good answers the readout shows.
function better(L: Matrix3, a: Indices, b: Indices): boolean {
  const lengthA = norm(apply(L, a));
  const lengthB = norm(apply(L, b));
  if (Math.abs(lengthA - lengthB) > SHADOW_TIE * (lengthA + lengthB)) {
    return lengthA < lengthB;
  }

  const sumA = a.reduce((total, x) => total + Math.abs(x), 0);
  const sumB = b.reduce((total, x) => total + Math.abs(x), 0);
  if (sumA !== sumB) {
    return sumA < sumB;
  }

  for (let d = 0; d < 3; d++) {
    if (a[d] !== b[d]) {
      return a[d] > b[d];
    }
  }
  return false;
}

// The vector slid along the row to where it is shortest, which leaves its
// shadow exactly where it was.
//
// Every vector differing from this one by a whole number of rows casts the
// same shadow and would do as well; what the readout should not show is one
// that runs a long way into the screen to reach a node just beside the one it
// started from. Both steps that bracket the shortest are tried, so that a
// vector standing exactly halfway is left as it is rather than pushed to the
// far side.
function slideAlongRow(L: Matrix3, row: Indices, v: Indices): Indices {
  const rowCart = apply(L, row);
  const exact = dot(apply(L, v), rowCart) / dot(rowCart, rowCart);
  const step = (steps: number) =>
    v.map((x, d) => x - steps * row[d]) as Indices;

  const low = step(Math.floor(exact));
  const high = step(Math.ceil(exact));
  return better(L, low, high) ? low : high;
}

// Every lattice vector worth weighing, with the shadow it casts: those with
// indices up to `limit`, slid along the row to their tidiest form.
//
// Only vectors whose first non-zero index is positive are walked over: a vector
// and its negative cast the same shadow, and one of the two is enough. Sliding
// before weighing means the whole set of vectors casting one shadow is weighed
// as the tidiest of them, so the walk is over shadows rather than over the many
// vectors that cast each.
function eachCandidate(
  L: Matrix3,
  row: Indices,
  axis: number[],
  limit: number,
  visit: (indices: Indices, cast: Cartesian, length: number) => void,
): void {
  const floor = SHADOW_FLOOR * norm(apply(L, row));
  for (let i = limit; i >= -limit; i--) {
    for (let j = limit; j >= -limit; j--) {
      for (let k = limit; k >= -limit; k--) {
        const leading = i !== 0 ? i : j !== 0 ? j : k;
        if (leading <= 0) {
          continue;
        }
        const indices = slideAlongRow(L, row, [i, j, k]);
        const cast = shadow(apply(L, indices), axis);
        const length = norm(cast);
        if (length > floor) {
          visit(indices, cast, length);
        }
      }
    }
  }
}

// The lattice vector to run a family of grid lines along, for one of the two
// screen axes: the shortest that lies in the plane of the screen and runs along
// `target`, or -- where the plane holds none -- the shortest whose shadow runs
// along it. Null if the lattice has neither, which is to say that `target` is
// not a direction in the crystal.
//
// The difference between the two is what sets how coarse the grid is, and the
// one in the plane is the one worth drawing: it is an axis of the lattice plane
// the view is facing, which is what the grid is meant to lay out. A vector that
// only casts its shadow along the same line runs into the screen as well, and
// its shadow is a fraction of the in-plane vector's -- fcc looked at down a
// cube axis has a3 casting half the shadow of a1 - a2 + a3, and it is the
// latter that lies in the plane.
//
// The plane holds a lattice vector only where it is a lattice plane, which is a
// different condition from the view being along a row of lattice points. The
// two coincide for a cubic lattice and part company for a general one, hence
// the fall back.
function alongScreenAxis(
  L: Matrix3,
  row: Indices,
  axis: number[],
  target: number[],
  limit: number,
): Indices | null {
  const tie = SHADOW_TIE * norm(apply(L, row));
  const sine = Math.sin((ALIGN_ANGLE_TOL * Math.PI) / 180.0);

  type Best = {indices: Indices | null; length: number};
  const inPlane: Best = {indices: null, length: Infinity};
  const anywhere: Best = {indices: null, length: Infinity};

  const keep = (best: Best, indices: Indices, length: number) => {
    const chosen = best.indices;
    if (
      length < best.length - tie ||
      (chosen !== null && length < best.length + tie && better(L, indices, chosen))
    ) {
      best.length = Math.min(best.length, length);
      best.indices = indices;
    }
  };

  eachCandidate(L, row, axis, limit, (indices, cast, length) => {
    // Along the target, either way about: how far the shadow lies off the
    // line, as a fraction of its own length.
    if (norm(cross(cast, target)) > sine * length * norm(target)) {
      return;
    }

    // Pointing the way the screen axis does, so that the first vector runs to
    // the right on screen and the second upward.
    const oriented =
      dot(cast, target) < 0 ? (indices.map((x) => -x) as Indices) : indices;
    keep(anywhere, oriented, length);

    // In the plane, rather than merely casting its shadow into it: none of it
    // runs along the view. Sliding along the row has already made each
    // candidate the shortest of the vectors casting its shadow, and that is the
    // one lying in the plane wherever the plane holds one.
    const vector = apply(L, oriented);
    if (Math.abs(dot(vector, axis)) <= sine * norm(vector)) {
      keep(inPlane, oriented, length);
    }
  });

  return inPlane.indices ?? anywhere.indices;
}

// The two lattice vectors whose shadows run along b1 and b2, as far as the
// lattice allows. Null if neither screen axis has a lattice vector along it.
//
// Both is the case worth having and the usual one. Only one happens often
// enough to be worth handling too: setting the axes makes the second
// orthogonal to the first, so a b2 typed as a direction in the crystal is left
// as one only where it was already square with b1. With one aligned, the other
// is the shortest vector that still steps between neighboring nodes -- so one
// family of lines runs square with the screen and the cell stays a primitive
// one, which is a better grid than either alone.
function alignedPair(
  L: Matrix3,
  row: Indices,
  axes: ViewAxes,
  axis: number[],
  limit: number,
): {pair: [Indices, Indices]; turnable: number | null} | null {
  const first = alongScreenAxis(L, row, axis, axes.b1, limit);
  const second = alongScreenAxis(L, row, axis, axes.b2, limit);

  if (first !== null && second !== null && determinant(first, second, row) !== 0) {
    // Neither may be turned around: each points the way its screen axis does,
    // and the two come out right-handed on their own, b1 and b2 being so.
    return {pair: [first, second], turnable: null};
  }

  // The partner is the one free to be turned around, wherever it stands.
  const paired = (fixed: Indices, slot: number) => {
    const partner = shortestShadow(L, row, axis, limit, fixed);
    if (partner === null) {
      return null;
    }
    return {
      pair: (slot === 0 ? [fixed, partner] : [partner, fixed]) as [
        Indices,
        Indices,
      ],
      turnable: slot === 0 ? 1 : 0,
    };
  };

  if (first !== null) {
    const aligned = paired(first, 0);
    if (aligned !== null) {
      return aligned;
    }
  }
  return second === null ? null : paired(second, 1);
}

// The vector with the shortest shadow of all, or -- with `fixed` given -- the
// shortest that steps to a node neighboring the one `fixed` steps to.
//
// That second question is the determinant test: taken with `fixed` and with the
// row itself, three lattice vectors span the whole lattice only if the
// determinant of their indices is one. Any other pair spans a sublattice, and
// its shadows step over nodes that the lattice does have. Body-centered cubic
// looked at down a cube axis is the plain case: the cube face is a lattice
// plane, but the shadow of the body-centered point sits at the middle of every
// square of it.
function shortestShadow(
  L: Matrix3,
  row: Indices,
  axis: number[],
  limit: number,
  fixed: Indices | null,
): Indices | null {
  const tie = SHADOW_TIE * norm(apply(L, row));
  const best: {indices: Indices | null; length: number} = {
    indices: null,
    length: Infinity,
  };

  eachCandidate(L, row, axis, limit, (indices, _cast, length) => {
    if (fixed !== null && Math.abs(determinant(fixed, indices, row)) !== 1) {
      return;
    }
    const chosen = best.indices;
    if (
      length < best.length - tie ||
      (chosen !== null && length < best.length + tie && better(L, indices, chosen))
    ) {
      best.length = Math.min(best.length, length);
      best.indices = indices;
    }
  });
  return best.indices;
}

// The two lattice vectors with the shortest shadows that step between
// neighboring nodes. Null if the search was too narrow to hold them.
function searchPair(
  L: Matrix3,
  row: Indices,
  axis: number[],
  limit: number,
): [Indices, Indices] | null {
  const first = shortestShadow(L, row, axis, limit, null);
  if (first === null) {
    return null;
  }
  const second = shortestShadow(L, row, axis, limit, first);
  return second === null ? null : [first, second];
}

// The grid a pair of lattice vectors makes: their shadows, how many lattice
// points a cell of them holds, and which rule they came from.
//
// `turnable` names which of the two, if either, may be negated to make the pair
// right-handed about the view axis -- so that the second runs counterclockwise
// from the first on screen. A vector lined up with a screen axis is not free to
// be turned, since that would point it the way the axis does not, and vectors
// asked for by name are left as they were asked for: the lines drawn are the
// same either way, and what is reported should be what was typed.
function gridFrom(
  L: Matrix3,
  row: Indices,
  axis: number[],
  pair: [Indices, Indices],
  cell: BackgroundGridCell,
  turnable: number | null,
): BackgroundGrid {
  const vectors: [Indices, Indices] = [pair[0], pair[1]];
  const shadows = vectors.map((v) => shadow(apply(L, v), axis)) as [
    Cartesian,
    Cartesian,
  ];

  const turn =
    (shadows[0][1] * shadows[1][2] - shadows[0][2] * shadows[1][1]) * axis[0] +
    (shadows[0][2] * shadows[1][0] - shadows[0][0] * shadows[1][2]) * axis[1] +
    (shadows[0][0] * shadows[1][1] - shadows[0][1] * shadows[1][0]) * axis[2];
  if (turnable !== null && turn < 0) {
    vectors[turnable] = vectors[turnable].map((x) => -x) as Indices;
    shadows[turnable] = shadows[turnable].map((x) => -x) as Cartesian;
  }

  return {
    axis: row,
    vectors,
    shadows,
    multiplicity: Math.abs(determinant(vectors[0], vectors[1], row)),
    cell,
  };
}

// The background grid for a lattice looked at along a view axis, or why there
// is none.
//
// `latticeVectors` are the lattice's vectors in Cartesian coordinates, as rows,
// the way the prim geometry payload holds them. `axes` are the view axes, b3 of
// which is the direction the camera looks from -- out of the screen toward the
// viewer -- and b1 and b2 of which are what the "axes" cell lines the grid up
// with. `chosen` is the pair to draw when the cell is "chosen", in this
// lattice's own indices.
export function makeBackgroundGrid(
  latticeVectors: number[][],
  axes: ViewAxes,
  cell: BackgroundGridCell = "axes",
  chosen: [Indices, Indices] | null = null,
): BackgroundGridResult {
  if (latticeVectors.length !== 3) {
    return {grid: null, error: null};
  }
  const L = latticeMatrix(latticeVectors);
  const L_inv = invert(L);
  if (L_inv === null) {
    return {grid: null, error: null};
  }

  const length = norm(axes.b3);
  if (length < 1e-10) {
    return {grid: null, error: null};
  }
  const axis = axes.b3.map((x) => x / length);

  const row = viewedAlongRow(L, L_inv, axis);
  if (row === null) {
    return {
      grid: null,
      error: "the view is not along a row of lattice points",
    };
  }

  if (cell === "chosen") {
    if (chosen === null) {
      return {grid: null, error: "the grid vectors are not lattice vectors"};
    }
    const floor = SHADOW_FLOOR * norm(apply(L, row));
    if (chosen.some((v) => norm(shadow(apply(L, v), axis)) <= floor)) {
      return {grid: null, error: "a grid vector lies along the view"};
    }
    if (determinant(chosen[0], chosen[1], row) === 0) {
      return {grid: null, error: "the two grid vectors are parallel on screen"};
    }
    return {grid: gridFrom(L, row, axis, chosen, "chosen", null), error: null};
  }

  // Along the view axes where they are directions in the crystal, and the
  // finest where they are not: a grid squared up with a screen the lattice has
  // no relation to would be a coincidence of the numbers rather than anything
  // about the crystal. Every width of search is tried for the alignment before
  // any of it is given up on.
  if (cell === "axes") {
    const aligned = alignedPair(L, row, axes, axis, ALIGN_SEARCH_LIMIT);
    if (aligned !== null) {
      return {
        grid: gridFrom(L, row, axis, aligned.pair, "axes", aligned.turnable),
        error: null,
      };
    }
  }

  for (const limit of SEARCH_LIMITS) {
    const pair = searchPair(L, row, axis, limit);
    if (pair !== null) {
      return {grid: gridFrom(L, row, axis, pair, "finest", 1), error: null};
    }
  }

  return {
    grid: null,
    error: "the row the view is along is too long to draw a grid from",
  };
}

// How far behind the block the grid is put, and how far past it the lines run,
// as a fraction of what the block covers in each direction.
//
// The depth is free: under a parallel projection the pattern lands in the same
// place on screen wherever along the view axis it is drawn, which is the whole
// reason for asking that the view be along a row of lattice points. All that is
// wanted of it is to be behind the atoms, so that they are drawn over it.
const GRID_DEPTH = 0.25;
const GRID_MARGIN = 0.2;

// Where the grid goes: which cells of it to draw, and how far back.
//
// `bounds` is the Cartesian box to cover, and `axis` the view axis -- a unit
// vector, pointing out of the screen toward the viewer, so that the smallest
// depth is the farthest away.
function placement(
  shadows: number[][],
  axis: number[],
  bounds: {min: number[]; max: number[]} | null,
): {first: number[]; last: number[]; depth: number} | null {
  if (bounds === null || shadows.length !== 2) {
    return null;
  }

  // The two shadows and the view axis are three independent directions, so
  // they are a frame like any other: this is what puts a corner of the box into
  // it, as a count of each shadow and a depth.
  const inverse = invert(latticeMatrix([shadows[0], shadows[1], axis]));
  if (inverse === null) {
    return null;
  }

  const low = [Infinity, Infinity, Infinity];
  const high = [-Infinity, -Infinity, -Infinity];
  for (const i of [0, 1]) {
    for (const j of [0, 1]) {
      for (const k of [0, 1]) {
        const corner = [
          i === 0 ? bounds.min[0] : bounds.max[0],
          j === 0 ? bounds.min[1] : bounds.max[1],
          k === 0 ? bounds.min[2] : bounds.max[2],
        ];
        const placed = apply(inverse, corner);
        for (let d = 0; d < 3; d++) {
          low[d] = Math.min(low[d], placed[d]);
          high[d] = Math.max(high[d], placed[d]);
        }
      }
    }
  }

  // Past the box on all four sides, so the grid does not stop short of the
  // block it is behind.
  return {
    first: [0, 1].map((d) =>
      Math.floor(low[d] - GRID_MARGIN * (high[d] - low[d])),
    ),
    last: [0, 1].map((d) =>
      Math.ceil(high[d] + GRID_MARGIN * (high[d] - low[d])),
    ),
    depth: low[2] - GRID_DEPTH * (high[2] - low[2]),
  };
}

// A point of the grid plane, at a whole number of steps along each shadow from
// where the origin's own shadow falls.
function node(
  shadows: number[][],
  axis: number[],
  depth: number,
  n: number,
  m: number,
): Cartesian {
  return [0, 1, 2].map(
    (d) => n * shadows[0][d] + m * shadows[1][d] + depth * axis[d],
  ) as Cartesian;
}

// The grid as line segments, in pairs of endpoints: two families of lines, one
// running along each shadow, on a plane past the far side of everything drawn.
//
// Empty if there would be more than `limit` lines, which is a grid too fine to
// be a background for anything.
export function backgroundGridLines(
  shadows: number[][],
  axis: number[],
  bounds: {min: number[]; max: number[]} | null,
  limit: number,
): Cartesian[] {
  const where = placement(shadows, axis, bounds);
  if (where === null) {
    return [];
  }
  const {first, last, depth} = where;
  if (last[0] - first[0] + last[1] - first[1] + 2 > limit) {
    return [];
  }

  const at = (n: number, m: number) => node(shadows, axis, depth, n, m);
  const lines: Cartesian[] = [];
  for (let i = first[0]; i <= last[0]; i++) {
    lines.push(at(i, first[1]), at(i, last[1]));
  }
  for (let j = first[1]; j <= last[1]; j++) {
    lines.push(at(first[0], j), at(last[0], j));
  }
  return lines;
}

// Where to draw the two vectors so they can be told apart: the corner of the
// grid the two shadows run away from, which is off the block on the lower left,
// where no atoms are drawn over them.
export function backgroundGridKey(
  shadows: number[][],
  axis: number[],
  bounds: {min: number[]; max: number[]} | null,
): Cartesian | null {
  const where = placement(shadows, axis, bounds);
  if (where === null) {
    return null;
  }
  return node(shadows, axis, where.depth, where.first[0], where.first[1]);
}

// A lattice vector of one lattice, in the whole-number coordinates of another
// it is a vector of. Null if it is not one of that lattice's vectors.
//
// What the readout is for: the grid may be drawn from the unit cells or the
// supercells, and a vector of those means little until it is said in terms of
// the primitive lattice vectors a, b, c.
export function inLatticeIndices(
  latticeVectors: number[][],
  otherVectors: number[][],
  indices: Indices,
): Indices | null {
  if (latticeVectors.length !== 3 || otherVectors.length !== 3) {
    return null;
  }
  const other_inv = invert(latticeMatrix(otherVectors));
  if (other_inv === null) {
    return null;
  }
  const frac = apply(other_inv, apply(latticeMatrix(latticeVectors), indices));
  const whole = frac.map((x) => Math.round(x)) as Indices;
  return frac.every((x, d) => Math.abs(x - whole[d]) < 1e-6) ? whole : null;
}

// Indices as a crystallographer writes them: [1 -1 0].
export function formatIndices(indices: number[]): string {
  return `[${indices.join(" ")}]`;
}
