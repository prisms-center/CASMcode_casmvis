// The path atoms take when a symmetry operation is applied to the structure
// they are drawn in.
//
// An operation carries an atom at Cartesian x to `R x + tau`, and a view can
// simply redraw the structure there. This works out the way between the two
// instead, so that the atoms can be seen travelling: they turn about the
// operation's own axis at a steady rate, sliding along it as they go -- which
// is what a screw is -- while a mirror carries them through its plane and the
// inversion through its center.
//
// The operation is taken apart into the pieces that have a path between them,
// rather than interpolated end to end. A straight line from x to `R x + tau`
// would cut the chord of every turn, so a rotation would read as the structure
// collapsing inward and springing back out; and it would put a screw's atoms
// nowhere near the helix they actually travel. So the axis is placed where it
// really is -- a screw axis or a glide plane generally does not pass through
// the origin -- and the turn about it is what the path follows.
//
// The whole structure moves as one, so the path is a single affine map and a
// frame of the animation costs one 3x4 matrix however many atoms are drawn.

// How fast the atoms turn, in degrees per second.
//
// The rate is what is held fixed rather than the duration: a 2-fold turns
// through 180 degrees and so takes twice as long as a 4-fold's 90, and every
// operation appears to turn at the same speed. How far the structure turned is
// then something the eye can read off the motion.
export const ANGULAR_SPEED_DEG_PER_S = 200.0;

// How long an operation with no turn in it takes instead: a mirror, a pure
// glide, or the inversion. There is no angle to set the pace, so this stands
// in for one. Near a 4-fold's, so that a mirror does not read as slower than
// the rotations it sits among.
export const MOTION_WITHOUT_TURN_MS = 450.0;

// Angles below this are no rotation at all. Well above the rounding in a
// Cartesian matrix built from a lattice, and far below the smallest angle a
// crystallographic operation can turn through, which is 60 degrees.
const ANGLE_TOLERANCE = 1e-6;

// Below this a translation is zero. Cartesian, in Angstroms, so this is a
// small fraction of any bond length.
const LENGTH_TOLERANCE = 1e-9;

// A symmetry operation, taken apart into the path its atoms follow.
//
// The atoms turn about the line through `center` along `axis`, through
// `angle`, while sliding along `slide` -- and, for an improper operation, are
// carried through the plane at `center` normal to `axis` on the way.
export interface SiteMotion {
  // A point on the operation's axis: a point of the rotation axis, of the
  // screw axis, or of the mirror or glide plane. Generally not the origin --
  // the 2-fold axes of a screw-bearing space group are offset from it, and
  // putting the turn at the origin instead would swing the atoms around a line
  // the operation does not turn about.
  center: [number, number, number];

  // Unit vector along the axis of the rotation, or the normal of the mirror
  // plane. All zeros for the inversion, which has neither and whose atoms
  // simply pass through `center`.
  axis: [number, number, number];

  // How far the structure turns about `axis`, in radians, signed by the right
  // hand rule about it. Zero for a mirror, a pure glide, and the inversion.
  angle: number;

  // Whether the operation reverses handedness. An improper operation is taken
  // as a rotoreflection -- the turn through `angle` about `axis`, and a
  // reflection through the plane normal to it -- so its atoms flatten onto
  // that plane halfway through and come out the other side.
  improper: boolean;

  // What is left to translate once the axis has been placed: along the axis
  // for a screw, within the plane for a glide, and zero for everything else.
  // Applied at a steady rate alongside the turn, which is what makes a screw's
  // path a helix.
  slide: [number, number, number];

  // How long the atoms take to travel, in milliseconds.
  durationMs: number;
}

type Vector = [number, number, number];

function dot(u: number[], v: number[]): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
}

function cross(u: number[], v: number[]): Vector {
  return [
    u[1] * v[2] - u[2] * v[1],
    u[2] * v[0] - u[0] * v[2],
    u[0] * v[1] - u[1] * v[0],
  ];
}

function norm(u: number[]): number {
  return Math.sqrt(dot(u, u));
}

// `matrix` times `v`, for a matrix held as its rows.
function apply(matrix: number[][], v: number[]): Vector {
  return [dot(matrix[0], v), dot(matrix[1], v), dot(matrix[2], v)];
}

function determinant(matrix: number[][]): number {
  const [a, b, c] = matrix;
  return (
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0])
  );
}

// A unit vector at right angles to `n`, whichever one is well conditioned:
// crossing with the Cartesian axis that `n` leans on least.
function perpendicularTo(n: Vector): Vector {
  const away = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
  const smallest = away.indexOf(Math.min(...away));
  const axis = [0.0, 0.0, 0.0];
  axis[smallest] = 1.0;
  const u = cross(n, axis);
  const length = norm(u);
  return [u[0] / length, u[1] / length, u[2] / length];
}

// Take a symmetry operation apart into the path its atoms follow.
//
// `matrix` is the Cartesian rotation R, as its rows, `translation` the
// Cartesian tau, and `axis` the operation's axis -- the rotation axis, or the
// normal of the mirror plane -- as CASM gives it, which is all zeros for the
// identity and the inversion. These are exactly the fields the equivalent
// supercells route serves per operation.
//
// Returns null when the operation moves no atom at all, which is the identity:
// there is nothing to show, and the caller should go straight to the answer.
export function makeSiteMotion(
  matrix: number[][],
  translation: number[],
  axis: number[],
): SiteMotion | null {
  const tau = [translation[0], translation[1], translation[2]];
  const improper = determinant(matrix) < 0.0;

  // The axis as a unit vector, or nothing when the operation has none.
  const length = norm(axis);
  const n: Vector | null =
    length > LENGTH_TOLERANCE
      ? [axis[0] / length, axis[1] / length, axis[2] / length]
      : null;

  if (n === null) {
    if (!improper) {
      // The identity. A factor group operation with no rotation and no
      // translation moves nothing, and there is no motion to show.
      if (norm(tau) < LENGTH_TOLERANCE) {
        return null;
      }
      // A translation on its own, which a primitive prim's factor group does
      // not hold -- but if one arrives, sliding the structure is the honest
      // way to show it.
      return {
        center: [0.0, 0.0, 0.0],
        axis: [0.0, 0.0, 0.0],
        angle: 0.0,
        improper: false,
        slide: [tau[0], tau[1], tau[2]],
        durationMs: MOTION_WITHOUT_TURN_MS,
      };
    }

    // The inversion: every atom travels along the line through the center of
    // inversion and out the far side of it. The center is the fixed point of
    // `x -> -x + tau`.
    return {
      center: [0.5 * tau[0], 0.5 * tau[1], 0.5 * tau[2]],
      axis: [0.0, 0.0, 0.0],
      angle: 0.0,
      improper: true,
      slide: [0.0, 0.0, 0.0],
      durationMs: MOTION_WITHOUT_TURN_MS,
    };
  }

  // How far the operation turns about its axis, and which way.
  //
  // A vector u at right angles to the axis lies in the plane an improper
  // operation reflects through, so the reflection leaves it alone and `R u` is
  // the turn alone -- which makes this one measurement serve rotations,
  // screws, mirrors, glides, and rotoinversions alike.
  const u = perpendicularTo(n);
  const w = cross(n, u);
  const turned = apply(matrix, u);
  const angle = Math.atan2(dot(w, turned), dot(u, turned));

  // Where the axis really is.
  //
  // Across the plane normal to the axis, an operation that turns has a fixed
  // point, and that point is where its axis passes through: solving
  // `(I - Rot) c = tau_perp` in the plane is what places a screw axis off the
  // origin. An operation that does not turn there -- a mirror or a glide --
  // has no such point, and what is left over is the glide's own translation.
  const alongAxis = dot(tau, n);
  const across = [
    tau[0] - alongAxis * n[0],
    tau[1] - alongAxis * n[1],
    tau[2] - alongAxis * n[2],
  ];

  const center: Vector = [0.0, 0.0, 0.0];
  if (Math.abs(angle) > ANGLE_TOLERANCE) {
    const cosine = Math.cos(angle);
    const sine = Math.sin(angle);
    const p = dot(across, u);
    const q = dot(across, w);
    // The inverse of `I - Rot(angle)` written in the (u, w) basis of the
    // plane. Its determinant is `2 (1 - cos)`, which is nonzero for every
    // angle but zero -- the case just excluded.
    const scale = 2.0 * (1.0 - cosine);
    const cu = ((1.0 - cosine) * p - sine * q) / scale;
    const cw = (sine * p + (1.0 - cosine) * q) / scale;
    for (let d = 0; d < 3; d++) {
      center[d] = cu * u[d] + cw * w[d];
    }
  }
  if (improper) {
    // Along the axis an improper operation reverses, so it has a fixed point
    // there too: that is the plane it reflects through, halfway along the
    // translation. This is what puts a d-glide's plane off the origin.
    for (let d = 0; d < 3; d++) {
      center[d] += 0.5 * alongAxis * n[d];
    }
  }

  // Whatever the placed axis does not account for. Taken as the difference
  // between the operation and the turn about that axis, so it comes out right
  // without having to reason about which parts cancelled: along the axis for a
  // screw, in the plane for a glide, and zero for an operation with a fixed
  // point.
  const turnedCenter = apply(matrix, center);
  const slide: Vector = [0.0, 0.0, 0.0];
  for (let d = 0; d < 3; d++) {
    slide[d] = tau[d] + turnedCenter[d] - center[d];
  }

  // The turn sets the pace wherever there is one.
  const durationMs =
    Math.abs(angle) > ANGLE_TOLERANCE
      ? ((Math.abs(angle) * 180.0) / Math.PI / ANGULAR_SPEED_DEG_PER_S) * 1000.0
      : MOTION_WITHOUT_TURN_MS;

  return {center, axis: n, angle, improper, slide, durationMs};
}

// `a` times `b`, both held as their rows, flattened.
function multiply(a: number[], b: number[]): number[] {
  const out = new Array<number>(9);
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      out[3 * i + j] =
        a[3 * i] * b[j] + a[3 * i + 1] * b[3 + j] + a[3 * i + 2] * b[6 + j];
    }
  }
  return out;
}

// Where the atoms are, a fraction `t` of the way through the motion: the
// affine map carrying every atom from where it started to where it is now, as
// the twelve entries of a 3x4 matrix in row order.
//
// At `t = 0` this is the identity and at `t = 1` it is the operation itself,
// `R x + tau`. In between the structure has turned `t` of the way about the
// axis and slid `t` of the way along it; an improper operation has also been
// scaled through its plane, reaching that plane exactly at `t = 0.5`.
export function siteMotionAffine(
  motion: SiteMotion,
  t: number,
  out: number[] = new Array<number>(12),
): number[] {
  const [nx, ny, nz] = motion.axis;
  const hasAxis = nx * nx + ny * ny + nz * nz > 0.5;

  let m: number[];
  if (!hasAxis) {
    // The inversion, and nothing else reaches here: the structure shrinks
    // through the center and grows back out inverted.
    const s = motion.improper ? 1.0 - 2.0 * t : 1.0;
    m = [s, 0.0, 0.0, 0.0, s, 0.0, 0.0, 0.0, s];
  } else {
    // The turn so far, by Rodrigues' rotation formula.
    const a = t * motion.angle;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = 1.0 - c;
    m = [
      c + nx * nx * k,
      nx * ny * k - nz * s,
      nx * nz * k + ny * s,
      ny * nx * k + nz * s,
      c + ny * ny * k,
      ny * nz * k - nx * s,
      nz * nx * k - ny * s,
      nz * ny * k + nx * s,
      c + nz * nz * k,
    ];

    if (motion.improper) {
      // The reflection, partway through: `I - 2 t n n'` leaves the plane alone
      // and takes what is off it down to the plane at `t = 0.5` and out to the
      // far side by `t = 1`, where it is the reflection itself. Composed with
      // the turn, the two together are the rotoreflection the operation is.
      const f = 2.0 * t;
      m = multiply(m, [
        1.0 - f * nx * nx,
        -f * nx * ny,
        -f * nx * nz,
        -f * ny * nx,
        1.0 - f * ny * ny,
        -f * ny * nz,
        -f * nz * nx,
        -f * nz * ny,
        1.0 - f * nz * nz,
      ]);
    }
  }

  // The turn is about the axis, not about the origin, so what the matrix does
  // to the center has to be undone: `x -> M (x - center) + center + t slide`.
  const [cx, cy, cz] = motion.center;
  for (let i = 0; i < 3; i++) {
    const moved = m[3 * i] * cx + m[3 * i + 1] * cy + m[3 * i + 2] * cz;
    out[4 * i] = m[3 * i];
    out[4 * i + 1] = m[3 * i + 1];
    out[4 * i + 2] = m[3 * i + 2];
    out[4 * i + 3] = motion.center[i] + t * motion.slide[i] - moved;
  }
  return out;
}
