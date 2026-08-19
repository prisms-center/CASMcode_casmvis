// Where a symmetry element sits, and how much of it to draw.
//
// An operation of the prim factor group has a place as well as an effect: a
// rotation turns the crystal about a particular line, and that line is
// somewhere -- generally not through the origin, since the screw axes of a
// space group are offset from it. `makeSiteMotion` already finds that line, as
// the axis the atoms are carried around; what is left is saying which
// operations have one and which part of an infinite line to put on screen.
//
// Those two are separate because they are known in different places. Which
// operation is chosen is the page's business, and the block it is drawn in is
// the view's, so the page names the line and the view measures it.
//
// Kept clear of the view so that the geometry can be tested without a canvas.

// The extension is explicit so that `node --test` can resolve this module.
import type {SiteMotion} from "./siteMotion.ts";

// The line a symmetry operation turns the crystal about: a point it passes
// through, and the direction it runs in.
export interface SymmetryAxis {
  center: [number, number, number];

  // Which way along the line to call forward: the direction the crystal turns
  // counterclockwise about, by the right hand rule. This is what separates a
  // 4⁺ from a 4⁻ -- the same line, turned about the opposite way -- so an
  // arrow drawn along it tells the two apart, and looking down it is looking
  // at a turn that runs counterclockwise on the screen.
  direction: [number, number, number];

  // Whether that direction means anything.
  //
  // A half turn is the same turn seen from either end -- it is its own reverse
  // -- so there is no sense to point at, and which way `direction` happens to
  // run is only where `atan2` landed on an angle of pi. Every other order
  // turns one way seen from the head and the other way seen from the tail.
  hasSense: boolean;

  // Whether the operation turns the crystal end for end along this line.
  //
  // A rotation and a screw leave every point's coordinate *along* the axis as
  // it was; a rotoinversion negates it about the point on the axis it inverts
  // through, so what was above that point comes back below it. True for the
  // rotoinversions and nothing else, and it is what decides how far the line
  // has to run -- see `axisSegment`.
  reversesAlong: boolean;
}

// A line segment in Cartesian coordinates, as its two ends.
export type Segment = [
  [number, number, number],
  [number, number, number],
];

// Below this an axis is no direction at all: the identity and the inversion,
// which have no axis, are given the zero vector.
const LENGTH_TOLERANCE = 1e-9;

// How near pi an angle has to be to be a half turn. Wide beside the rounding
// in a Cartesian matrix built from a lattice, which runs to a few parts in a
// billion, and far narrower than the gap to the next crystallographic angle,
// which is the 120 degrees of a 3-fold.
const HALF_TURN_TOLERANCE = 1e-6;

// How far past the block a symmetry axis is drawn, at each end, as a fraction
// of the extent it spans. The line is a fact about the crystal and not about
// the cells that happen to be on screen, and running it out beyond them says
// so.
//
// A floor rather than the whole story: what has to fit past the block is the
// arrowhead, and a share of the block does not measure that. See
// `axisDrawing`.
export const AXIS_OVERHANG = 0.2;

// The arrowhead on a symmetry axis, as fractions of the prim cell's own size.
// Long enough beside its width to read as a point rather than a bead, and wide
// enough that end-on -- looking down the axis, which is the view a rotation
// reads best from -- the disc it becomes is still a mark on the screen.
//
// Sized from the prim cell and not from the line it caps, so that it stays the
// same size as the drawn block grows. A head that were a fixed share of the
// line would be right for one cell and a spike for a hundred: the line is as
// long as the block is deep, while the axis it marks is a feature of the
// crystal, at the crystal's own scale.
export const AXIS_HEAD_LENGTH = 0.25;
export const AXIS_HEAD_RADIUS = 0.09;

// Clear space between the atoms and the base of the arrowhead, as a fraction
// of the head's own length -- so the head and the room around it grow and
// shrink together, being one mark between them.
export const AXIS_HEAD_GAP = 0.4;

// What the head is sized from when the prim has no size to give: a degenerate
// cell, whose volume is zero. A share of what the line reaches across, which
// is the same rule the line itself once used throughout.
export const AXIS_HEAD_FALLBACK_SHARE = 0.15;

// The line an operation turns the crystal about, or null when it has none.
//
// Only the operations that turn about a line have one: a rotation, a screw,
// and a rotoinversion, whose turn is the first half of what it does -- the
// inversion that finishes it is a point on the same line, from
// `inversionPoint`. A mirror and a glide carry an axis too, but it is the
// normal of their plane and not a line the crystal turns about -- drawn as a
// line it would show a plane's worth of symmetry as a stick through the middle
// of it. The identity and the inversion have no axis at all.
//
// The point the line is named by is the motion's own center, which is where
// the atoms are actually carried around: a screw axis offset from the origin
// is found by solving `(I - Rot) c = tau_perp`, and taking the same answer
// here is what keeps the drawn line and the travelling atoms in agreement.
export function operationAxis(
  motion: SiteMotion | null,
  opType: string,
): SymmetryAxis | null {
  if (motion === null) {
    return null;
  }
  if (opType !== "rotation" && opType !== "screw" && opType !== "rotoinversion") {
    return null;
  }
  const n = motion.axis;
  if (Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) < LENGTH_TOLERANCE) {
    return null;
  }

  // `makeSiteMotion` measures the turn by the right hand rule about the axis
  // it was given, so the sign of the angle says which end of that axis the
  // turn runs counterclockwise about -- and turning the direction around for a
  // negative angle is the whole of what separates a 4⁺ from a 4⁻ here.
  //
  // The direction does not depend on which end CASM named the axis by: flip
  // that and the measured angle changes sign with it, and the two cancel.
  //
  // A rotoinversion's turn is the one that pairs with an inversion, which is
  // the turn CASM reports and the turn its ⁺ or ⁻ names -- so the arrow agrees
  // with the symbol, and with the atoms, which travel that way and are then
  // carried through the point on the axis. Pairing the turn with a reflection
  // instead would reverse it, and the arrow would point against the operation's
  // own sign.
  const forward = motion.angle < 0.0 ? -1.0 : 1.0;
  return {
    center: [...motion.center],
    direction: [forward * n[0], forward * n[1], forward * n[2]],
    hasSense: Math.abs(Math.abs(motion.angle) - Math.PI) > HALF_TURN_TOLERANCE,
    // The rotoinversions are the operations with an axis that reverse along
    // it, and `improper` names them exactly.
    reversesAlong: motion.improper === "inversion",
  };
}

// The point an operation carries the crystal through, or null when it carries
// it through none.
//
// The inversion has one, and so does a rotoinversion: it turns the crystal
// about its axis and then inverts it through a point on that axis, which is
// the point every atom passes through on its way to the far side. Both are the
// operation's own fixed point, which is what `makeSiteMotion` already finds --
// so the marker drawn here sits exactly where the travelling atoms converge.
//
// A mirror and a glide are the improper operations that do *not* have one:
// they reverse the crystal through a plane, and every point of that plane is
// fixed. A rotation and a screw reverse nothing.
//
// Taken from the path rather than from the operation's name, unlike
// `operationAxis`, and for a reason worth keeping: the mark is a claim about
// where the atoms are about to go, so it should be read off the very thing
// that sends them there. The two agree -- `improper` is "inversion" for
// exactly CASM's "inversion" and "rotoinversion" -- but only one of them
// cannot come apart.
export function inversionPoint(
  motion: SiteMotion | null,
): [number, number, number] | null {
  if (motion === null || motion.improper !== "inversion") {
    return null;
  }
  return [...motion.center];
}

// One length standing for the size of a cell: the edge of the cube holding the
// same volume.
//
// What it is for is sizing the marks drawn on a symmetry axis. Those belong to
// the crystal and not to the block of cells that happens to be on screen, so
// they are sized from the prim cell, and a supercell drawn ten cells deep gets
// the same arrowhead a single cell does rather than one ten times as long.
//
// The volume, rather than the longest vector or the mean of the three, because
// it is one number for the cell however the cell is turned, and it does not
// swing about when a lattice is described by a differently shaped cell of the
// same size.
export function cellScale(vectors: number[][]): number {
  const [a, b, c] = vectors;
  const volume =
    a[0] * (b[1] * c[2] - b[2] * c[1]) -
    a[1] * (b[0] * c[2] - b[2] * c[0]) +
    a[2] * (b[0] * c[1] - b[1] * c[0]);
  return Math.cbrt(Math.abs(volume));
}

// How far a symmetry axis reaches: the shadow the drawn block casts on it.
//
// The block is projected onto the axis and the shadow runs from the least to
// the greatest of the eight corners -- so the line drawn from it is as long as
// what is on screen is deep in that direction, and no longer than it has to be
// past that.
//
// The projection, and not the axis clipped to the faces of the block, and the
// reason is the operation itself. A rotation about an axis leaves every point's
// coordinate *along* that axis untouched: it moves things only in the plane
// across it. So the block's shadow on the axis is the one measurement of the
// block that the operation cannot change, and the segment drawn from it stands
// still while the block turns about it -- which is what an axis has to do to
// be believed. Clipping to the faces would give a segment that grew and shrank
// with each step, and would give no segment at all for an axis that runs
// alongside the block rather than through it, which is where a good many of
// them are: the 2-fold axes of a screw-bearing space group pass along the cell
// edges.
//
// Returned as the two distances from the point the axis is named by, least
// first, or null for an axis with no direction.
export function axisShadow(
  axis: SymmetryAxis,
  cellVectors: number[][],
  origin: number[],
): [number, number] | null {
  const n = unitDirection(axis);
  if (n === null) {
    return null;
  }
  const {center} = axis;

  // How far along the axis a point lies, measured from the point the axis is
  // named by. Only this component matters: how far a corner stands off to the
  // side of the axis says nothing about where the segment starts and stops.
  const along = (point: number[]): number =>
    (point[0] - center[0]) * n[0] +
    (point[1] - center[1]) * n[1] +
    (point[2] - center[2]) * n[2];

  let least = Infinity;
  let greatest = -Infinity;
  for (const corner of blockCorners(cellVectors, origin)) {
    const t = along(corner);
    least = Math.min(least, t);
    greatest = Math.max(greatest, t);
  }
  return [least, greatest];
}

// The eight corners of a block of cells, which for a sheared cell are not
// those of a box -- so every one is taken rather than the extremes assumed.
//
// What the symmetry elements are measured against when there are no atoms to
// measure: an empty prim, or a highlight that has set every site aside.
export function blockCorners(
  cellVectors: number[][],
  origin: number[],
): number[][] {
  const corners: number[][] = [];
  for (const i of [0, 1]) {
    for (const j of [0, 1]) {
      for (const k of [0, 1]) {
        corners.push(
          [0, 1, 2].map(
            (d) =>
              origin[d] +
              i * cellVectors[0][d] +
              j * cellVectors[1][d] +
              k * cellVectors[2][d],
          ),
        );
      }
    }
  }
  return corners;
}

// The shadow a set of points casts on the axis, as the two distances from the
// point the axis is named by.
//
// What the axis is measured against, in preference to the block's corners:
// the atoms are carried by the operation exactly -- each one lands on a site
// of the crystal, and a rotoinversion's fixed point sends the whole set to its
// mirror image about that point -- while the *outline* is placed by the whole
// cells of an accumulated translation, and a non-symmorphic operation leaves
// it a fraction of a cell away from the atoms it belongs to. Measured against
// the outline, an axis breathes by that fraction at every step; measured
// against the atoms, it stands still.
export function pointsShadow(
  axis: SymmetryAxis,
  points: number[][],
): [number, number] | null {
  const n = unitDirection(axis);
  if (n === null || points.length === 0) {
    return null;
  }
  const {center} = axis;
  let least = Infinity;
  let greatest = -Infinity;
  for (const point of points) {
    const t =
      (point[0] - center[0]) * n[0] +
      (point[1] - center[1]) * n[1] +
      (point[2] - center[2]) * n[2];
    least = Math.min(least, t);
    greatest = Math.max(greatest, t);
  }
  return [least, greatest];
}

// The line to draw for a symmetry axis: its block's shadow, run out past the
// block at each end.
//
// `clearance` is how much room the caller needs past the block -- what the
// arrowhead and the atoms it must not sit on take up, from `axisDrawing`. The
// overhang is the greater of that and `AXIS_OVERHANG`, so a block deep enough
// to give the line room on its own is drawn exactly as before.
//
// A line that reverses along itself is drawn symmetric about the point it
// reverses about, and that is the whole of what a rotoinversion needs.
// Applying one carries the block's shadow `[a, b]` to `[-b, -a]` -- the
// coordinate along the axis is negated about the inversion point -- and
// applying it again brings it back, so the shadows of every image in the
// cycle, however long the cycle is, are those two. Their hull is what a
// symmetric line spans. Nothing has to be known about the cycle to work this
// out, and the segment does not merely cover the images: it is *the same
// segment* for each of them, so the line no longer shifts back and forth as
// the operation is applied. That is the property a rotation gets for free,
// its shadow being unmoved.
export function axisSegment(
  axis: SymmetryAxis,
  cellVectors: number[][],
  origin: number[],
  clearance: number = 0.0,
): Segment | null {
  const shadow = axisShadow(axis, cellVectors, origin);
  return shadow === null ? null : spanSegment(axis, shadow, clearance);
}

// The same, for a shadow already measured -- of the atoms, say, rather than of
// the block's corners.
export function spanSegment(
  axis: SymmetryAxis,
  shadow: [number, number],
  clearance: number = 0.0,
): Segment | null {
  const n = unitDirection(axis);
  if (n === null) {
    return null;
  }
  const [least, greatest] = shadow;
  const {center} = axis;

  const at = (t: number): [number, number, number] =>
    [0, 1, 2].map((d) => center[d] + t * n[d]) as [number, number, number];

  // The shadow itself, or the hull of it and its image where the operation
  // turns the structure end for end. The shadow is measured from the point the
  // axis is named by, which for a rotoinversion is the point it inverts
  // through, so reaching the same distance either side of zero is all the
  // symmetry takes -- and it holds exactly, since the atoms it is measured
  // from are carried onto their mirror image about that point.
  const reach = Math.max(Math.abs(least), Math.abs(greatest));
  const from = axis.reversesAlong ? -reach : least;
  const to = axis.reversesAlong ? reach : greatest;

  // The same overhang at each end, so the segment stays centered on what it
  // spans and keeps the one property it is drawn this way for: the operation
  // cannot move it. Measured as a share of what is being spanned rather than
  // of the symmetrized reach, since that is what the line is being run out
  // past, and the operation leaves its depth alone either way.
  const overhang = Math.max(AXIS_OVERHANG * (greatest - least), clearance);
  return [at(from - overhang), at(to + overhang)];
}

// The direction as a unit vector, or null where there is no direction to take.
function unitDirection(axis: SymmetryAxis): [number, number, number] | null {
  const {direction} = axis;
  const length = Math.sqrt(
    direction[0] * direction[0] +
      direction[1] * direction[1] +
      direction[2] * direction[2],
  );
  if (length < LENGTH_TOLERANCE) {
    return null;
  }
  return [
    direction[0] / length,
    direction[1] / length,
    direction[2] / length,
  ];
}

// A symmetry axis, measured out for drawing: where its line runs and how big
// the arrowheads that cap it are.
//
// What this settles that the line alone does not is that **the head has to
// clear the structure**. The head sits at the end of the line, and the line
// used to run past the block by a share of the block's own depth -- which for
// a single cell is a fraction of a cell, less than the head is long. The head
// then sat over the corner atoms, and only looked right once several cells had
// been asked for and the share had grown into something. The room it needs
// does not scale with the block: it is the head's own length, plus the atoms
// standing proud of the cell corner, plus a gap.
//
// So the line is grown to fit the head rather than the head cut to fit the
// line: the head keeps the crystal's own size at every block size, which is
// what it is sized from the prim cell for, and the whole mark reads the same
// at `Mult.` 1 as at 10.
export interface AxisDrawing {
  segment: Segment;

  // The cone at the end of the line: how long, and how wide at its base.
  headLength: number;
  headRadius: number;
}

// `shadow` is what the line has to span, from `pointsShadow` for the atoms or
// `axisShadow` for a block's corners. `largestSite` is the radius of the
// biggest atom drawn: an atom at the end of the shadow stands that far past it
// along the axis, and the head has to clear the atom, not its center.
export function axisDrawing(
  axis: SymmetryAxis,
  shadow: [number, number],
  primVectors: number[][],
  largestSite: number,
): AxisDrawing | null {
  // The crystal's own scale, with what is spanned standing in for a degenerate
  // cell that has none to give.
  const wanted = AXIS_HEAD_LENGTH * cellScale(primVectors);
  const headLength =
    wanted > 0.0
      ? wanted
      : AXIS_HEAD_FALLBACK_SHARE * (shadow[1] - shadow[0] + 2.0 * largestSite);
  const headRadius = (AXIS_HEAD_RADIUS / AXIS_HEAD_LENGTH) * headLength;

  // Everything that has to fit between the structure and the tip of the line:
  // the atom standing past the end of the shadow, the gap, and the head.
  const clearance =
    largestSite + AXIS_HEAD_GAP * headLength + headLength;
  const segment = spanSegment(axis, shadow, clearance);
  if (segment === null) {
    return null;
  }
  return {segment, headLength, headRadius};
}

// The plane a symmetry operation reflects the crystal through, or null when it
// reflects it through none.
//
// A mirror and a glide are the operations whose element is a plane rather than
// a line. `operationAxis` gives them nothing on purpose: their axis is the
// *normal* of that plane, and a line drawn along it would show a plane's worth
// of symmetry as a stick through the middle of it. This is what is drawn for
// them instead.
//
// Where it sits is taken from the path the atoms follow, as the axis and the
// inversion point are. A glide plane is generally offset from the origin --
// half of the operation's translation runs along the normal, and the plane
// sits at the half of that, which is what puts a d-glide a quarter of a cell
// off -- and `makeSiteMotion` has already solved for it.
export interface SymmetryPlane {
  // A point of the plane: the operation's own fixed point across the normal,
  // which is the foot of the perpendicular from the Cartesian origin.
  point: [number, number, number];

  // The unit normal of the plane. Need not be normalized by the caller;
  // everything here measures with a normalized copy.
  normal: [number, number, number];

  // What the operation carries the crystal along *within* the plane: the glide
  // translation, and all zeros for a mirror.
  //
  // This is the whole of what separates the two, since the plane a glide
  // reflects through is a plane like any other. Drawn as an arrow lying in the
  // patch, so the two are told apart by looking.
  glide: [number, number, number];
}

// How far past the atoms the patch of a plane reaches, as a fraction of the
// patch's own width. The plane is a fact about the crystal and not about the
// cells on screen, and running it out past them says so -- the same claim
// `AXIS_OVERHANG` makes for a line, and a smaller share of a larger thing.
export const PLANE_OVERHANG = 0.15;

// How far a mitred corner may run out past the corner it is cutting, as a
// multiple of the margin.
//
// The margin is applied by pushing each edge of the shadow outward and letting
// consecutive edges meet again, so a corner of the shadow stays a corner of
// the patch. Where two edges meet at a sharp angle they meet again a long way
// out -- at `margin / sin(half the interior angle)` from the corner, which
// runs away to nothing as the angle closes -- and a shadow that is nearly a
// line has two such corners. Past this the corner is cut off square instead,
// which is the miter limit a stroked outline uses and for the same reason.
//
// At 4 the corners kept are those of 29 degrees and wider. A right angle, the
// commonest corner a block casts, runs out by 1.41 and is kept.
export const PLANE_MITER_LIMIT = 4.0;

// The most of a glide's own translation its arrowhead may take.
//
// The head is sized from the prim cell, like an axis' -- see
// `AXIS_HEAD_LENGTH` -- but a glide's translation is a fraction of a lattice
// vector and can be shorter than the head that marks it, which would leave a
// head with no shaft to sit on. Halving it is what keeps an arrow an arrow.
export const GLIDE_HEAD_SHARE = 0.5;

// The plane's own coordinates: where they are measured from, and the two
// orthonormal directions they are measured along.
//
// `u × w` is the normal, so the three are a right-handed frame, and a point at
// (s, t) in them is at `origin + s u + t w` in Cartesian coordinates.
export interface PlaneFrame {
  origin: [number, number, number];
  u: [number, number, number];
  w: [number, number, number];
}

// What a set of points takes up on a plane: their outline seen down the
// normal, as a convex loop in the plane's own coordinates, counterclockwise
// about the normal. The first point is not repeated at the end.
export interface PlaneShadow extends PlaneFrame {
  hull: [number, number][];
}

// A symmetry plane, measured out for drawing.
//
// Given in the plane's own coordinates rather than in Cartesian ones: the
// patch is flat, everything drawn on it is flat, and a caller that places one
// group on the plane can then draw the lot in two dimensions.
export interface PlaneDrawing extends PlaneFrame {
  // The patch, as a convex loop like `PlaneShadow.hull` -- that hull, grown to
  // stand clear of the atoms it was measured from.
  outline: [number, number][];

  // The arrow drawn for the glide translation, as its two ends in the same
  // coordinates -- tail first. Null for a mirror, which has none.
  //
  // Tail to head it is the operation's own translation, drawn between the
  // shadow of a site and the shadow of the site the glide carries it to -- so
  // it is read against the basis rather than laid on the plane as a legend.
  // See `glideArrow`.
  glide: [[number, number], [number, number]] | null;

  // The cone at the end of that arrow: how long, and how wide at its base.
  // Both zero when there is no arrow.
  headLength: number;
  headRadius: number;
}

// The plane an operation reflects the crystal through, or null when it has
// none.
//
// Gated on the operation's name, as `operationAxis` is, and for the same
// reason: which operations have a plane is a fact about the kind of operation,
// while where that plane is is a fact about the path. The identity, the
// inversion, the rotations, the screws, and the rotoinversions all reflect
// through no plane.
export function operationPlane(
  motion: SiteMotion | null,
  opType: string,
): SymmetryPlane | null {
  if (motion === null) {
    return null;
  }
  if (opType !== "mirror" && opType !== "glide") {
    return null;
  }
  const n = motion.axis;
  if (Math.sqrt(n[0] * n[0] + n[1] * n[1] + n[2] * n[2]) < LENGTH_TOLERANCE) {
    return null;
  }
  return {
    point: [...motion.center],
    normal: [n[0], n[1], n[2]],
    // Whatever the placed plane does not account for, which for a mirror or a
    // glide is exactly the part of the translation lying in the plane: the
    // part along the normal was spent placing the plane itself.
    glide: [...motion.slide],
  };
}

// The shadow a set of points casts on a plane: their outline, seen down the
// normal, in the plane's own coordinates.
//
// The plane's counterpart of `pointsShadow`, and it rests on the same
// argument. A reflection moves points only *along* the normal: it leaves every
// point's two coordinates within the plane exactly as they were. So the
// block's shadow on the plane is the one measurement of the block that the
// operation cannot change, and a patch cut from it stands still while the
// block is reflected across it. Clipping the plane to the faces of the block
// would give a patch that grew and shrank at every step, and no patch at all
// for a plane that runs alongside the block rather than through it -- which is
// where a good many of them are.
//
// The convex hull of the shadow rather than a rectangle around it, because a
// rectangle would have to be squared up to *something*, and a plane of a
// crystal has no preferred pair of directions within it that a lattice of any
// shape would agree on. The hull has nothing to choose: it is the outline of
// what the block casts, whatever shape that is.
export function planeShadow(
  plane: SymmetryPlane,
  points: number[][],
): PlaneShadow | null {
  const frame = planeFrame(plane.normal);
  if (frame === null || points.length === 0) {
    return null;
  }
  const [u, w] = frame;
  const {point} = plane;
  const flat = points.map((p): [number, number] => {
    const away = [p[0] - point[0], p[1] - point[1], p[2] - point[2]];
    return [
      away[0] * u[0] + away[1] * u[1] + away[2] * u[2],
      away[0] * w[0] + away[1] * w[1] + away[2] * w[2],
    ];
  });
  return {
    origin: [point[0], point[1], point[2]],
    u,
    w,
    hull: convexHull(flat),
  };
}

// The whole of what is drawn for a symmetry plane: the patch, and the arrow
// along the glide translation for an operation that has one.
//
// `points` is what the patch has to span -- the atoms on screen, or
// `blockCorners` where there are none. `largestSite` is the radius of the
// biggest atom drawn: an atom at the rim of the shadow stands that far past
// its own center, and a patch that stopped at the centers would be a plane
// with atoms hanging over its edge.
//
// `anchor` is the site the glide arrow is hung on -- see `glideArrow`. Null,
// or a prim with no sites at all, leaves it on the plane's own point.
export function planeDrawing(
  plane: SymmetryPlane,
  points: number[][],
  primVectors: number[][],
  largestSite: number,
  anchor: number[] | null = null,
): PlaneDrawing | null {
  const shadow = planeShadow(plane, points);
  if (shadow === null) {
    return null;
  }
  const {origin, u, w, hull} = shadow;

  // Past the atoms, and past that by a share of the patch's own width. The
  // margin is applied to the hull rather than to every point behind it: the
  // offset costs a corner per *edge*, and a hull of a few edges is all that is
  // left of a block of fifty thousand atoms by then.
  const margin = Math.max(PLANE_OVERHANG * width(hull), largestSite);

  // The patch is the atoms' shadow and nothing else's. A glide's arrow is
  // drawn on it and plays no part in cutting it: the outline says how far the
  // crystal reaches across the plane, and a mirror and a glide through the
  // same plane, with the same atoms in front of it, are drawn the same size.
  // The arrow may reach past the rim, and does when the site it is hung on is
  // carried out of the block -- what would be wrong is the plane growing a
  // lobe wherever the arrow happens to have stepped to.
  const outline = grow(hull, margin);

  // The glide, in the plane's own coordinates. It lies in the plane, so
  // measuring it along the two in-plane directions loses nothing.
  const g = plane.glide;
  const glide: [number, number] = [
    g[0] * u[0] + g[1] * u[1] + g[2] * u[2],
    g[0] * w[0] + g[1] * w[1] + g[2] * w[2],
  ];
  const reach = Math.hypot(glide[0], glide[1]);
  if (reach < LENGTH_TOLERANCE) {
    return {origin, u, w, outline, glide: null, headLength: 0.0, headRadius: 0.0};
  }

  // The crystal's own scale, as an axis' arrowheads are sized, but never so
  // much of the arrow that nothing is left of the shaft.
  const headLength = Math.min(
    AXIS_HEAD_LENGTH * cellScale(primVectors),
    GLIDE_HEAD_SHARE * reach,
  );
  const headRadius = (AXIS_HEAD_RADIUS / AXIS_HEAD_LENGTH) * headLength;

  return {
    origin,
    u,
    w,
    outline,
    glide: glideArrow(shadow, glide, anchor),
    headLength,
    headRadius,
  };
}

// Where the glide arrow runs, in the plane's own coordinates: from the shadow
// of `anchor` to the shadow of where the glide carries it.
//
// The arrow is drawn among the atoms, and this is what makes that worth doing.
// A reflection leaves every in-plane coordinate as it was, so for any site x
//
//     shadow(g(x)) = shadow(x) + tau
//
// exactly: the shadow of a site and the shadow of the site the glide sends it
// to differ by the glide translation itself. An arrow between the two is not a
// legend laid on the plane -- it runs from one atom's shadow to another's, and
// what it spans is how far the crystal slides, read against the sites it
// slides. Its midpoint is worth knowing too: `(x + g(x)) / 2` is
// `shadow(x) + tau / 2`, so the arrow is centered on the halfway point of that
// atom's actual travel.
//
// Which site to hang it on is a choice, and it falls to the caller because
// there is nothing here to make it with. It is not the nearest site to the
// plane: a glide plane has sites in pairs either side of it, so the nearest is
// tied by construction and a rule that picks one of them picks by accident.
// The first site of the prim is a name the crystal answers to whatever is on
// screen -- unmoved by the block, by `Mult.`, and by the centering.
//
// It is not unmoved by the operations, and should not be: the caller passes
// the site where it is *now*, carried by whatever has been applied. Apply the
// glide itself and the atom the arrow was hung on lands where the arrow's head
// was, so the arrow steps along by its own translation and the next step of
// the same row is drawn. That is the operation's own doing, seen once per
// press, and it is why the anchor is a position rather than a basis index.
//
// With no site to hang it on -- a prim with an empty basis -- the arrow falls
// back to the plane's own point, which is the shadow of the Cartesian origin.
// The lattice's shadow is a lattice of points in the plane and this is one of
// them, so it is still a point the crystal names, just not one with an atom on
// it.
function glideArrow(
  frame: PlaneFrame,
  glide: [number, number],
  anchor: number[] | null,
): [[number, number], [number, number]] {
  const {origin, u, w} = frame;
  const tail: [number, number] =
    anchor === null
      ? [0.0, 0.0]
      : (() => {
          const away = [0, 1, 2].map((d) => anchor[d] - origin[d]);
          return [
            away[0] * u[0] + away[1] * u[1] + away[2] * u[2],
            away[0] * w[0] + away[1] * w[1] + away[2] * w[2],
          ];
        })();
  return [tail, [tail[0] + glide[0], tail[1] + glide[1]]];
}

// Two orthonormal directions lying in the plane, or null where the normal is
// no direction at all.
//
// `u × w` is the normal, which makes the frame right-handed: a caller placing
// the patch by these two directions and the normal has a rotation and not a
// reflection.
//
// Which pair it is does not matter and cannot be made to: no lattice shape
// gives a plane two directions that every lattice shape would agree on. What
// it has to be is the *same* pair whenever the plane is the same, so that the
// patch does not spin about its own normal as the view is redrawn -- so it is
// taken from the normal alone, by crossing with the Cartesian axis the normal
// leans on least, which is the best conditioned of the three.
function planeFrame(
  normal: number[],
): [[number, number, number], [number, number, number]] | null {
  const length = Math.hypot(normal[0], normal[1], normal[2]);
  if (length < LENGTH_TOLERANCE) {
    return null;
  }
  const n: [number, number, number] = [
    normal[0] / length,
    normal[1] / length,
    normal[2] / length,
  ];
  const away = [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])];
  const leastOn = away.indexOf(Math.min(...away));
  const other = [0.0, 0.0, 0.0];
  other[leastOn] = 1.0;
  const u = cross(n, other);
  const scale = Math.hypot(u[0], u[1], u[2]);
  const unit: [number, number, number] = [
    u[0] / scale,
    u[1] / scale,
    u[2] / scale,
  ];
  return [unit, cross(n, unit)];
}

function cross(a: number[], b: number[]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

// How wide a loop is, as the greatest distance between two of its points.
//
// One number for a patch however the patch is turned, and it does not depend
// on which pair of in-plane directions the frame happened to pick -- the same
// property `cellScale` is taken by volume for.
function width(loop: [number, number][]): number {
  let widest = 0.0;
  for (let i = 0; i < loop.length; i++) {
    for (let j = i + 1; j < loop.length; j++) {
      widest = Math.max(widest, Math.hypot(loop[i][0] - loop[j][0], loop[i][1] - loop[j][1]));
    }
  }
  return widest;
}

// The convex hull of a set of points in the plane, counterclockwise, by
// Andrew's monotone chain.
//
// Points on the interior of a hull edge are dropped, so a set that is a single
// point comes back as one point and a set strung out along a line comes back
// as its two ends -- both degenerate loops, and both grown into a proper patch
// by `grow`.
function convexHull(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const distinct = sorted.filter(
    (p, i) => i === 0 || p[0] !== sorted[i - 1][0] || p[1] !== sorted[i - 1][1],
  );
  if (distinct.length <= 2) {
    return distinct;
  }

  // Which side of the line from `o` to `a` the point `b` falls on: positive to
  // the left, and zero on the line.
  const turn = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

  const chain = (from: [number, number][]): [number, number][] => {
    const out: [number, number][] = [];
    for (const p of from) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0.0) {
        out.pop();
      }
      out.push(p);
    }
    // The last point of each chain is the first of the other.
    return out.slice(0, -1);
  };
  return [...chain(distinct), ...chain([...distinct].reverse())];
}

// A convex loop grown outward by `margin`, everywhere, keeping its corners.
//
// Every edge is pushed out by `margin` across its own normal, and consecutive
// edges are then run on until they meet again. So an edge of the patch is
// parallel to the edge of the shadow it came from and exactly `margin` beyond
// it, and a corner of the shadow is still a corner: a block casting a square
// shadow gets a square patch, not a square with its corners rounded off.
//
// Where two edges meet at too sharp an angle they meet again too far out, and
// the corner is cut off square instead -- see `PLANE_MITER_LIMIT`. A shadow with
// fewer than three corners has no edges to push at all, and is grown from its
// own two directions.
function grow(loop: [number, number][], margin: number): [number, number][] {
  if (margin <= 0.0 || loop.length === 0) {
    return loop;
  }
  if (loop.length < 3) {
    return growDegenerate(loop, margin);
  }

  // The outward normal of the edge leaving each vertex. The loop is
  // counterclockwise, so its inside is to the left of an edge and the outward
  // normal is the edge turned a quarter turn to the right.
  const normals = loop.map((from, i): [number, number] => {
    const to = loop[(i + 1) % loop.length];
    const edge = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(edge[0], edge[1]);
    return [edge[1] / length, -edge[0] / length];
  });

  const grown: [number, number][] = [];
  for (let i = 0; i < loop.length; i++) {
    const corner = loop[i];
    // The edge arriving at this vertex, and the one leaving it.
    const arriving = normals[(i + loop.length - 1) % loop.length];
    const leaving = normals[i];

    // Where the two pushed-out edges meet. Each is the line of points `margin`
    // beyond the corner across its own normal.
    const met = meetOfEdges(corner, arriving, leaving, margin);
    const out =
      met === null
        ? Infinity
        : Math.hypot(met[0] - corner[0], met[1] - corner[1]);
    if (met !== null && out <= PLANE_MITER_LIMIT * margin) {
      grown.push(met);
      continue;
    }
    // Too sharp to carry to a point, or two edges too near parallel to meet
    // anywhere useful: cut it off square, which is the two edges' own ends.
    grown.push([corner[0] + margin * arriving[0], corner[1] + margin * arriving[1]]);
    grown.push([corner[0] + margin * leaving[0], corner[1] + margin * leaving[1]]);
  }
  return grown;
}

// Where the two edges meeting at `corner`, each pushed out by `margin` across
// its own normal, meet again. Null where they are too near parallel to say.
function meetOfEdges(
  corner: [number, number],
  arriving: [number, number],
  leaving: [number, number],
  margin: number,
): [number, number] | null {
  const det = arriving[0] * leaving[1] - arriving[1] * leaving[0];
  if (Math.abs(det) < 1e-12) {
    return null;
  }
  const a = corner[0] * arriving[0] + corner[1] * arriving[1] + margin;
  const b = corner[0] * leaving[0] + corner[1] * leaving[1] + margin;
  return [
    (a * leaving[1] - arriving[1] * b) / det,
    (arriving[0] * b - a * leaving[0]) / det,
  ];
}

// A loop of one or two points grown by `margin`: a square around the point, or
// a rectangle around the segment.
//
// Every side is exactly `margin` from what it was grown from, as the mitred
// offset leaves them, and the corners are square. A single atom or a row of
// them is what gets here -- an empty prim's block corners can cast either.
function growDegenerate(
  loop: [number, number][],
  margin: number,
): [number, number][] {
  const [first] = loop;
  const last = loop[loop.length - 1];
  const span = [last[0] - first[0], last[1] - first[1]];
  const length = Math.hypot(span[0], span[1]);
  // A point has no direction of its own, so the frame's lends it one.
  const along: [number, number] =
    length > 0.0 ? [span[0] / length, span[1] / length] : [1.0, 0.0];
  const across: [number, number] = [-along[1], along[0]];
  const at = (end: [number, number], out: number, side: number): [number, number] => [
    end[0] + margin * (out * along[0] + side * across[0]),
    end[1] + margin * (out * along[1] + side * across[1]),
  ];
  return [
    at(first, -1.0, -1.0),
    at(last, 1.0, -1.0),
    at(last, 1.0, 1.0),
    at(first, -1.0, 1.0),
  ];
}
