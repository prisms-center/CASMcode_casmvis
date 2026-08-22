// Draw a prim -- its unit cell and basis sites -- in 3-D (react-three-fiber).
//
// The react counterpart of the Bokeh prim view (`PrimDashboard` in
// casm.project.plot), which draws the same thing as a rotatable 2-D
// projection. Both take the prim from the same server payload, so what differs
// is only the rendering: here there is a real depth buffer and the camera
// orbits in the browser, rather than a view basis recomputed in Python on
// every rotation step.
//
// Site coloring and highlighting follow the Bokeh view: a site is drawn as its
// first allowed occupant, in that species' color and at its size, and a
// highlighted site keeps its size but is darkened and outlined in the highlight
// color. What this view adds is a choice of coloring by asymmetric unit
// instead, and a shade per occupant where several share a chemical name.

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";

import {Canvas, ThreeEvent, useFrame, useThree} from "@react-three/fiber";
import {
  Billboard,
  GizmoHelper,
  GizmoViewport,
  Html,
  Line,
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
} from "@react-three/drei";
import * as THREE from "three";

import {
  PrimGeometryData,
  PrimSiteAttribute,
  PrimSiteInfo,
  PrimSitePlacement,
  SiteCoordinateRepData,
  adjustColor,
  formatCoordinate,
  makeOccupantColors,
  siteAttributeMatches,
  siteRadius,
  siteSpeciesColor,
} from "./primGeometry";
import {NO_CELL_SHIFT} from "./cellTranslation";
import type {PrimDrawnCounts} from "./primViewChips";
import {
  DrawnSite,
  GhostSites,
  SiteExpansion,
  countDrawnSites,
  makeDrawnSites,
} from "./drawnSites";
import {cellsHolding, fractionalIn} from "./drawnCells";
import type {LegendEntry} from "./drawnOccupants";
import OccupantLegend from "./OccupantLegend";
import {applySiteRep, identitySiteRep} from "./siteCoordinateRep";
import {SiteMotion, siteMotionAffine} from "./siteMotion";
import {ViewAxes, invert, latticeMatrix} from "./viewAxes";
// What the view can be set to, and the limits on it, apart from the drawing:
// the settings text reads and writes these and cannot import this file.
export {
  MARKER_SCALE_DEFAULT,
  MARKER_SCALE_MAX,
  MARKER_SCALE_MIN,
  OUTLINE_WIDTH_DEFAULT,
  OUTLINE_WIDTH_MAX,
  OUTLINE_WIDTH_MIN,
  UNHIGHLIGHTED_SCALE_DEFAULT,
  UNHIGHLIGHTED_SCALE_MAX,
  UNHIGHLIGHTED_SCALE_MIN,
} from "./primViewOptions";
import {
  OUTLINE_WIDTH_DEFAULT,
  UNHIGHLIGHTED_SCALE_DEFAULT,
} from "./primViewOptions";
import {usePrimChrome} from "./primViewChrome";
export type {
  PrimBackgroundGrid,
  PrimCellLines,
  PrimLatticeVectors,
  PrimMasterGrid,
  PrimOriginPlacement,
  PrimPeriodicImages,
  PrimProjection,
} from "./primViewOptions";
import type {
  PrimBackgroundGrid,
  PrimCellLines,
  PrimLatticeVectors,
  PrimMasterGrid,
  PrimOriginPlacement,
  PrimPeriodicImages,
  PrimProjection,
} from "./primViewOptions";
import {
  backgroundGridKey,
  backgroundGridLines,
  formatIndices,
  makeBackgroundGrid,
} from "./backgroundGrid";
import type {
  BackgroundGrid,
  BackgroundGridCell,
  Indices,
} from "./backgroundGrid";
import {
  axisDrawing,
  axisShadow,
  blockCorners,
  cellScale,
  planeDrawing,
  pointsShadow,
} from "./symmetryElements";
import type {SymmetryAxis, SymmetryPlane} from "./symmetryElements";

// Unit cell edges, and the three lattice vectors of the cell at the origin.
// The lattice vector colors are the axis colors of the orientation gizmo, so
// a, b, c read the same way x_1, x_2, x_3 do there.
export const CELL_COLOR = "#888888";
export const LATTICE_VECTOR_COLORS = ["#d62728", "#2ca02c", "#1f77b4"];

// A symmetry element: the line an operation turns about, the point it carries
// the crystal through, and the plane it reflects it across. Category10's
// purple, which is clear of the three lattice vector colors and of the grey
// the cell edges are drawn in -- an axis lying along a cell edge has to be
// tellable from it.
//
// One color for the three, since they are one thing between them: an operation
// has whichever of them it has, and only ever one at a time to speak of.
export const SYMMETRY_AXIS_COLOR = "#9467bd";

// How solid the face of a symmetry plane is drawn.
//
// A plane is the one symmetry element with an inside, and it is drawn among
// the atoms rather than beside them -- a mirror plane of a crystal cuts
// through the middle of the block, with sites on both sides of it and often
// sitting in it. Faint enough that the atoms behind it are still read as
// atoms, and solid enough that the plane is read as a surface and not as a
// stray outline.
export const SYMMETRY_PLANE_OPACITY = 0.16;

// Sides on the cone. Enough that its silhouette is a smooth triangle, its
// end-on disc a circle, and the highlight travelling around it unbroken, at a
// cost of a few dozen triangles.
const ARROWHEAD_SEGMENTS = 32;

// How a solid surface takes the light. The atoms', and the arrowheads on a
// symmetry axis with them, so that a head is lit like the structure it points
// through and its shading can be read off in the same way.
const SURFACE_ROUGHNESS = 0.45;
const SURFACE_METALNESS = 0.0;

// The circle drawn at a point the crystal is carried through -- the center of
// an inversion, or of the inversion that finishes a rotoinversion.
//
// An open circle is what an inversion center is drawn as on a space group
// diagram, and open is what makes it usable here: the point it marks is very
// often a site, since a crystal's inversion centers sit on atoms as readily as
// between them, and a filled mark there would be an atom drawn over an atom.
// A circle wider than the atom leaves it plainly visible inside, and the mark
// plainly visible around it.
//
// Radius: the crystal's own scale, as the arrowheads are sized, but never
// close enough to a drawn site to touch it. `markerScale` can be turned up
// until the atoms are far larger than the cell, so the clearance is what
// decides in the end.
export const INVERSION_MARK_RADIUS = 0.16;
export const INVERSION_MARK_CLEARANCE = 1.4;

// Points around the circle. A closed ring, so the first is repeated at the
// end; at this count the straight sides are well under a pixel at any size the
// mark is drawn.
const INVERSION_MARK_SEGMENTS = 64;

// How a highlighted site is drawn, following the Bokeh prim view: the fill is
// darkened and the marker gets a thick outline in the highlight color, at
// unchanged size. Sites outside the highlight are left alone.
//
// `HIGHLIGHT_COLOR` and `SELECTED_COLOR_FACTOR` are that view's own defaults --
// the color its picker starts on, and the factor its styles tab applies through
// `adjust_color`.
export const HIGHLIGHT_COLOR = "cyan";
export const SELECTED_COLOR_FACTOR = -0.3;

// Outline thickness, in Angstroms. The range offered for it, and why it is an
// absolute width rather than a fraction of the site or a number of pixels, are
// in `primViewOptions.ts` with the other settable ranges.
export const OUTLINE_WIDTH = OUTLINE_WIDTH_DEFAULT;

// Categorical colors for coloring by asymmetric unit. Category10, the same
// palette `casm.project.plot` uses for the same purpose.
export const CATEGORY_COLORS = [
  "#1f77b4",
  "#ff7f0e",
  "#2ca02c",
  "#d62728",
  "#9467bd",
  "#8c564b",
  "#e377c2",
  "#7f7f7f",
  "#bcbd22",
  "#17becf",
];

// Fraction of the view the drawn cells are framed to fill.
const FRAMING_MARGIN = 1.3;

// The orientation gizmo, and the a, b, c dial that can be drawn beside it.
//
// `GizmoHelper` places the gizmo by the offset from the corner of the view to
// its center, and it takes `GIZMO_RADIUS` around that: `GizmoViewport` draws
// itself at a scale of 40 with an axis head, half a head wide, centered at
// each end of a unit axis. The dial is an overlay placed from the same corner,
// clear of the gizmo and level with it. All in pixels.
const GIZMO_MARGIN = 60;
const GIZMO_RADIUS = 60;
const DIAL_SIZE = 78;
const DIAL_GAP = 12;

// How far the corners of the view are rounded. Exported because what is drawn
// against the view's edges -- the bar above it, and anything that opens
// between the two -- has to take the same corner, or the column reads as a
// stack of unrelated boxes.
export const VIEW_RADIUS = 8;

// Length of the longest lattice vector in the dial, and how far past the tip
// of a spoke its label sits.
const DIAL_RADIUS = 25;
const DIAL_LABEL_OFFSET = 9;

// Default for `gutter`. Wide enough to put the pointer in without aiming.
export const GUTTER_DEFAULT = 60;

// How finely a site's sphere is tessellated, by how many are drawn.
//
// `sphereGeometry(1, W, H)` is `2 * W * (H - 1)` triangles, and every site
// pays that, so this is what sets the frame rate for a large block: at the
// finest setting, 50,000 sites is 60 million triangles a frame. A handful of
// sites are large on screen and want a smooth outline; tens of thousands are a
// few pixels across, where the facets do not show.
const SPHERE_DETAIL: {
  upTo: number;
  widthSegments: number;
  heightSegments: number;
}[] = [
  {upTo: 1000, widthSegments: 32, heightSegments: 20}, // 1216 triangles
  {upTo: 10000, widthSegments: 24, heightSegments: 14}, // 624
  {upTo: 50000, widthSegments: 16, heightSegments: 10}, // 288
  {upTo: Infinity, widthSegments: 10, heightSegments: 6}, // 100
];

function sphereArgs(count: number): [number, number, number] {
  const detail = SPHERE_DETAIL.find((row) => count <= row.upTo)!;
  return [1.0, detail.widthSegments, detail.heightSegments];
}

// Above this many sites, hovering is turned off.
//
// `InstancedMesh.raycast` has no acceleration structure: it walks every
// instance on every pointer move, and does full triangle raycasting against
// each one the ray's neighborhood contains. That cost grows with the block
// while the worth of hovering does not -- one site among a hundred thousand is
// not what is being read anyway.
export const HOVER_LIMIT = 20000;

// How far the pointer may travel between going down and coming up and still
// count as a pick rather than a drag.
//
// react-three-fiber fires a click handler on whatever was under the pointer
// when it went *down*, however far it travelled before coming up: its own
// distance check guards only the path where nothing was hit. Atoms are large
// on screen here, so an orbit drag that starts and ends on the same one would
// otherwise move the pivot in the middle of the drag. `event.delta` is that
// distance in pixels.
//
// Measured from the *second* press of the double-click, so an ordinary one is
// a pixel or two and a hand that shakes is a few more; a drag meant as a drag
// is tens. Four is chosen from that gap and not from the two the library
// allows a miss: the cost of being tight here is a double-click that does
// nothing, which reads as the feature being broken, and the cost of being
// loose is a nudge-drag that recenters -- which one press of RESET undoes.
const CLICK_SLOP = 4;

// The card that reads out the hovered site: how far it stands off the atom,
// and how close it may come to the edge of the drawing.
const HOVER_CARD_GAP = 8;
const HOVER_CARD_MARGIN = 6;

// Where that card is put, in pixels within the canvas, given the point the
// atom projected to and how large the card turned out to be.
//
// It is kept inside the drawing rather than allowed out of it. The card is
// appended into react-three-fiber's own wrapper around the canvas, which is
// `overflow: hidden`, and that wrapper sits inside the rounded frame below,
// which is `overflow: hidden` for the sake of the radius: a card that hangs
// off the drawing is cut off either way, and drei's `portal` prop would only
// move which of the two does the cutting. Escaping both means portalling to
// something outside the frame, where the card would then be drawn over the
// page beside the view -- and a readout of an atom that is not over the atom's
// own drawing is worse than one that is nudged a few pixels. Bounding it here
// also assumes nothing about what drei appends to, which is a detail of a
// library this file does not own.
//
// Beside the atom and level with it by preference, as it has always been.
// Right is flipped to left when the card would run off that edge, since there
// is a whole card's width to be had by changing sides; top and bottom are slid
// rather than flipped, because level with the atom is already the middle of
// the two and there is no other side to go to.
function hoverCardOffset(
  anchor: [number, number],
  card: [number, number],
  view: [number, number],
): [number, number] {
  const [x, y] = anchor;
  const [cardWidth, cardHeight] = card;
  const [viewWidth, viewHeight] = view;

  let left = x + HOVER_CARD_GAP;
  if (left + cardWidth > viewWidth - HOVER_CARD_MARGIN) {
    left = x - HOVER_CARD_GAP - cardWidth;
  }
  let top = y - cardHeight / 2;

  // The near edge is clamped last, so that a card larger than the view starts
  // at the margin and runs off the far edge rather than the other way about:
  // what it says is read from its top left corner.
  left = Math.max(HOVER_CARD_MARGIN, Math.min(left, viewWidth - HOVER_CARD_MARGIN - cardWidth));
  top = Math.max(HOVER_CARD_MARGIN, Math.min(top, viewHeight - HOVER_CARD_MARGIN - cardHeight));

  return [left - x, top - y];
}

// Scratch for the projection below, so that following the pointer around the
// drawing allocates nothing per frame.
const HOVER_CARD_PROJECTED = new THREE.Vector3();

// Where the camera starts: on the -x_2 side looking along +x_2, with +x_3 up,
// so +x_1 runs to the right.
const INITIAL_VIEW_DIRECTION: [number, number, number] = [0, -1, 0];
const INITIAL_UP: [number, number, number] = [0, 0, 1];

// The whole view: where the camera looks from, what it looks at, and how much
// of the scene it takes in.
//
// Held across every change that rebuilds the scene or replaces the camera, so
// that turning, panning, and zooming survive a change to the number of cells or
// the projection. Only a new prim or the Reset view button starts over.
//
// `viewHeight` rather than a zoom or a distance because those two mean
// different things to the two cameras: a perspective camera's apparent size
// comes from its distance, an orthographic camera's from its zoom. The world
// height taken in at the point being looked at is the quantity both agree on,
// so it is what carries the zoom across a projection switch.
interface CameraView {
  // From the point the camera looks at, toward the camera. Unit length.
  direction: THREE.Vector3;

  up: THREE.Vector3;

  // The point the camera looks at -- the center of the drawn cells until the
  // view is panned.
  target: THREE.Vector3;

  // World height visible at the target, in Angstroms.
  viewHeight: number;

  // Distance from the target to the camera. Only a standoff for an
  // orthographic camera, which sees the same thing from any distance; for a
  // perspective camera it is re-derived from `viewHeight`.
  distance: number;
}

// Where the camera stands, apart from which way it faces: what a pan and a
// zoom change. Handed in to put a view back where it was; see `viewStand`.
export interface CameraStand {
  // The point the camera looks at, in Cartesian coordinates.
  target: number[];

  // The world height taken in at that point, in Angstroms.
  height: number;
}

// The view that takes in the whole block of cells, looking from `direction`.
function fitView(
  center: [number, number, number],
  radius: number,
  size: { width: number; height: number },
  direction: THREE.Vector3,
  up: THREE.Vector3,
): CameraView {
  const diameter = 2.0 * radius * FRAMING_MARGIN;

  // Fitting the width takes a taller view than fitting the height when the
  // canvas is narrower than it is tall.
  const aspect = size.height > 0 ? size.width / size.height : 1.0;
  const viewHeight = diameter / Math.min(1.0, aspect);

  return {
    direction: direction.clone().normalize(),
    up: up.clone(),
    target: new THREE.Vector3(...center),
    viewHeight,
    distance: radius * 3.0,
  };
}

// Read the view back off a camera, to be restored after the scene changes.
function readView(camera: THREE.Camera, target: THREE.Vector3, height: number): CameraView {
  const distance = camera.position.distanceTo(target);
  const perspective = camera as THREE.PerspectiveCamera;
  const orthographic = camera as THREE.OrthographicCamera;

  const viewHeight = perspective.isPerspectiveCamera
    ? 2.0 * distance * Math.tan((perspective.fov * Math.PI) / 360.0)
    : height / orthographic.zoom;

  return {
    direction: camera.position.clone().sub(target).normalize(),
    up: camera.up.clone(),
    target: target.clone(),
    viewHeight,
    distance,
  };
}

export const PROJECTION_LABELS: Record<PrimProjection, string> = {
  "single-point": "Single point",
  orthographic: "Orthographic",
};

// What sets a site's base color.
//
// A site is drawn as its first allowed occupant, so the two occupant colorings
// differ only where occupants share a chemical name: "Default occupant" gives
// each of those its own shade, "(chemical name)" draws them alike.
export type PrimColorBy = "default_occ" | "default_chemical_name" | "asymmetric_unit";

export const COLOR_BY_LABELS: Record<PrimColorBy, string> = {
  default_occ: "Default occupant",
  default_chemical_name: "Default occupant (chemical name)",
  asymmetric_unit: "Equivalent sites",
};

// Which sites to highlight: those whose `attribute` equals `value`.
export interface PrimHighlight {
  attribute: PrimSiteAttribute;
  value: string;
}

export const MASTER_GRID_LABELS: Record<PrimMasterGrid, string> = {
  none: "None",
  primitive: "Primitive cells",
  unit: "Unit cells",
  supercell: "Supercells",
};

// Light blue, well clear of the grey the cell lines are drawn in and of the
// three lattice vector colors, and pale enough to read as a background.
export const MASTER_GRID_COLOR = "#4fa3e3";

// Above this many lines the grid is left undrawn. A grid is a background, and
// one dense enough to cost anything is one that has filled the view with lines
// and hidden what it is a background for.
const MASTER_GRID_LIMIT = 20000;

export const BACKGROUND_GRID_LABELS: Record<PrimBackgroundGrid, string> =
  MASTER_GRID_LABELS;

// Where the grid's own two vectors are named. The same three choices the other
// sets of vectors have, except that "at the origin" is at the corner of the
// grid: the origin's own shadow is behind the atoms, where a key cannot be
// read.
export const BACKGROUND_VECTORS_LABELS: Record<PrimLatticeVectors, string> = {
  origin: "At the grid corner",
  none: "None",
  cartesian: "With the Cartesian axes",
};

// How far the camera may turn from the row the grid was worked out for before
// the grid is taken away, in degrees.
//
// It is not a tolerance on the arithmetic -- that is `backgroundGrid.ts`'s --
// but on the mouse: a drag turns the view by degrees at a time, and this only
// has to be small enough that the first frame of one is past it. Panning and
// zooming do not turn the view at all, and neither does turning in the plane
// of the screen, so none of those disturb the grid.
const BACKGROUND_GRID_HOLD = 0.25;

// The vectors the "chosen" cell starts from: a and b, which are a grid for
// some views and nothing for others, and are there to be edited.
export const BACKGROUND_GRID_CHOSEN_DEFAULT = [
  [1, 0, 0],
  [0, 1, 0],
];

// What the two vectors are called where they are drawn as a dial, which has no
// room for their indices.
const BACKGROUND_GRID_LABELS_SHORT = ["g1", "g2"];

export const CELL_LINES_LABELS: Record<PrimCellLines, string> = {
  primitive: "Primitive cells",
  unit: "Unit cells",
  supercell: "Supercell only",
  none: "None",
};

// Where the Cartesian origin sits in the drawn block: at the corner the cell
// is built from, or in the middle of it.
//
// Centering is worth having because the symmetry is about the origin. An
// operation turns the structure about an axis through or near it, so a block
// built out from a corner is swept away bodily, while a block around the
// origin very nearly lands back on itself -- its atoms travel a short way and
// arrive close to where other atoms already were. See `centeringCellShift` for
// why the middle is only approximate.
export const ORIGIN_PLACEMENT_LABELS: Record<PrimOriginPlacement, string> = {
  corner: "At a cell corner",
  center: "At the cell center",
};

export const PERIODIC_IMAGES_LABELS: Record<PrimPeriodicImages, string> = {
  on: "On",
  off: "Off",
};

export const LATTICE_VECTORS_LABELS: Record<PrimLatticeVectors, string> = {
  origin: "At the origin",
  none: "None",
  cartesian: "With the Cartesian axes",
};

// Where the sites go, for each choice of cell lines: atoms fill whatever cells
// are outlined.
//
// Outlining the primitive cells wants every site in the cell that carries it.
// Outlining the unit cells or the supercell wants the sites to fill what is
// outlined -- and those two are the same request, since the unit cells `U->S`
// names tile the supercell exactly. With nothing outlined the supercell is
// still what the camera frames, so the sites fill that.
//
// The two cannot be had at once: the primitive cells tile a staircase region
// of the same volume as the parallelepiped, not the parallelepiped itself.
export const SITE_PLACEMENT_FOR_CELL_LINES: Record<PrimCellLines, PrimSitePlacement> = {
  primitive: "cell",
  unit: "supercell",
  supercell: "supercell",
  none: "supercell",
};

// What the two sets of vectors are called where they are drawn.
const PRIMITIVE_LABELS = ["a", "b", "c"];
const UNIT_CELL_LABELS = ["a'", "b'", "c'"];

function baseColor(
  geometry: PrimGeometryData,
  occupantColors: Record<string, string>,
  site: PrimSiteInfo,
  colorBy: PrimColorBy,
): string {
  if (colorBy === "asymmetric_unit") {
    return CATEGORY_COLORS[site.asymmetric_unit_index % CATEGORY_COLORS.length];
  }
  if (colorBy === "default_occ") {
    return occupantColors[site.default_occ] ?? siteSpeciesColor(geometry, site);
  }
  return siteSpeciesColor(geometry, site);
}

// How to draw one basis site, worked out once per site rather than once per
// atom.
//
// Everything here depends on the site alone, not on which cell it is drawn in,
// so a block of a hundred thousand atoms still decides it a handful of times.
// That matters because the per-atom work would otherwise include parsing a hex
// color string and testing a highlight attribute, and those run again every
// time anything about the block changes.
// How to draw one entry of a caller-supplied draw table.
//
// Plain values, so that a caller building one needs no three.js: the view
// parses the color once and darkens the highlighted entries by
// `selectedColorFactor`, which is what `makeSiteDrawParams` does for the
// prim's own table.
export interface DrawEntry {
  // Hex, as `PrimGeometryData.species` gives it.
  color: string;

  // Radius in Angstroms, before `markerScale`.
  radius: number;

  isHighlighted: boolean;
}

// What the hover card says about a site's symmetry, when the prim's own answer
// is not the right one for what is drawn.
//
// A configuration is the case this exists for: an occupation breaks symmetry
// the prim has, so `PrimSiteInfo.site_name` and the prim site point groups
// describe a different crystal. The view does not know that -- it knows only
// that the caller has taken these three over.
export interface SiteSymmetryLabels {
  // The asymmetric unit the site is in, "s1", "s2", ..., in place of
  // `PrimSiteInfo.site_name`.
  site_name: string;

  pointgroup_international: string;
  pointgroup_schoenflies: string;
}

// The labels for one site of the block, addressed by `(sublattice, cell)` and
// by nothing else -- exactly as `SiteExpansion` is, and for the same reason:
// the block may repeat the caller's cell and carries periodic images, so its
// own walk position indexes nothing. Returning null says the caller cannot
// answer for that site, and the card then says nothing about its symmetry
// rather than falling back to the prim's.
export type SiteSymmetryAt = (
  sublattice: number,
  cell: number[],
) => SiteSymmetryLabels | null;

interface SiteDrawParams {
  isHighlighted: boolean;

  // The fill, already darkened if the site is highlighted.
  color: THREE.Color;

  // Radius in Angstroms, before `markerScale`.
  radius: number;
}

function makeSiteDrawParams(
  geometry: PrimGeometryData,
  occupantColors: Record<string, string>,
  colorBy: PrimColorBy,
  highlight: PrimHighlight | null,
  selectedColorFactor: number,
): SiteDrawParams[] {
  return geometry.sites.map((site) => {
    const isHighlighted =
      highlight !== null &&
      siteAttributeMatches(site, highlight.attribute, highlight.value);
    const fill = baseColor(geometry, occupantColors, site, colorBy);
    return {
      isHighlighted,
      color: new THREE.Color(
        isHighlighted ? adjustColor(fill, selectedColorFactor) : fill,
      ),
      radius: siteRadius(geometry, site),
    };
  });
}

// Where an atom is, for the hover readout: its coordinate in each of the
// three cells there are to read it against.
//
// Named so there is no doubt which: the same atom is at 1.25 of a prim cell
// and 0.125 of an eight-cell supercell, and neither is more the answer than
// the other.
//
// The three lattices, and which one each reading is against:
//
//     P    the primitive cell. The prim as it was given, and it never
//          transforms -- not for a supercell, not for a multiplier, and not
//          for any operation applied.
//     U    the unit cell, U = P T, for T the prim -> unit matrix in the
//          Supercell settings. T *does* change as operations are applied: an
//          operation turns the cell the drawing is read in along with the
//          crystal, so U turns with it.
//     S    the supercell, S = U M, for M the unit -> super matrix. It turns
//          with the crystal for the same reason, M itself staying put.
//
// Each is a column vector matrix -- its columns are the lattice vectors, and a
// Cartesian coordinate is x = P x_frac -- so a fractional coordinate is that
// matrix inverted and applied: `prim` is P^-1 x, `unit` is U^-1 x, and
// `supercell` is S^-1 x. The payloads hold the same vectors as the *rows* of a
// list, `geometry.lattice_vectors[0]` being a in Cartesian coordinates, and
// `latticeMatrix` is the transpose that makes P, U or S out of them. The
// server sends S; U the page builds itself out of P and T, which is exact and
// needs no answer to have come back -- see `cellVectorsOf`.
//
// *Not wrapped*, and that is the point of it. What was reported before was the
// basis site's own coordinate from the payload, always inside one cell, which
// says where a site sits in the prim and nothing at all about the atom under
// the pointer -- not which cell it is in, not where the centering put it, and
// not where an operation carried it. The unwrapped coordinate says all of
// that: the whole part is the cell, the rest is the position within it.
// All three are given, because the same atom has a different coordinate in
// each and which one answers the question depends on the question.
//
// The prim cell is the one that says whether the atom is where the crystal has
// a site: the whole part is the lattice point and the rest is the basis site's
// own coordinate, and an operation of the space group carries a site onto a
// site, so that rest is unchanged however many are applied. The unit cell and
// the supercell say where the atom sits in what is drawn, which is a different
// question, and their answers move as operations carry the drawing onto other
// cells -- the supercell an operation lands on is spanned by different integer
// combinations of the prim vectors, so 0.75 of it is not 0.75 of the prim.
//
// **`prim` is against P, and only ever against P**, however far the atoms have
// been carried and whatever has been applied. That is what makes it the
// reading that says the atom is on a site of the crystal, and it is CASM's
// `IntegralSiteCoordinate` convention: `b` names the basis site and (i, j, k)
// the unit cell, both in the untransformed prim, so a site named that way
// means the same thing here, in a query, and in a file on disk -- see
// `siteCoordinateRep.ts`, which reads that pair off exactly rather than from
// this reading's floor. A coordinate that means something else depending on
// which operations happen to have been applied to a view is not a coordinate
// anyone can use. `unit` and `supercell` are against U and S, which is to say
// against the cell now named in the settings -- a different question, whose
// answer moves as operations carry the drawing onto other cells.
function placeOf(
  point: number[],
  // P: the prim as the crystal has it, the lattice vectors the payload came
  // with, and never the turned ones the outline is drawn from. See above.
  primVectors: number[][],
  // U = P T, the unit cell the Supercell matrix names.
  unitCellVectors: number[][],
  // S = U m.
  superlatticeVectors: number[][],
): {
  prim: number[] | null;
  unit: number[] | null;
  supercell: number[] | null;
} | null {
  const inCell = (cell: number[][]): number[] | null =>
    cell.length === 3 ? fractionalIn(cell, point) : null;

  return {
    prim: inCell(primVectors),
    unit: inCell(unitCellVectors),
    supercell: inCell(superlatticeVectors),
  };
}

// The cell edges: those of every primitive cell, of every unit cell, or only
// the twelve of the supercell as a whole, according to `cellLines`.
//
// All three are the same drawing over different cells -- a set of origins and
// the three vectors a cell is spanned by -- so they are one loop, and only the
// choice of those two differs.
//
// Where a set of lattice vectors is drawn in the scene it already covers the
// three edges leaving the origin, so those are left out; `drawnVectors` says
// which sets are drawn. Only an edge that really coincides with one is
// dropped, since dropping a longer edge would leave the cell open.
function CellEdges({
  primVectors,
  primCells,
  unitCellVectors,
  unitCells,
  superlatticeVectors,
  cellLines,
  drawnVectors,
  shift,
}: {
  // The primitive cell's three vectors, as drawn: turned by whatever has been
  // applied to the crystal, which is what keeps them around their atoms.
  primVectors: number[][];

  // The primitive cells to outline, as lattice points of the lattice *before*
  // anything was applied: the block the atoms are drawn from, and not the
  // block the server describes once an operation has been applied.
  //
  // The two have to name one block, because `primVectors` are already turned.
  // A corner is `sum_i l_i * primVectors_i`, which is the image of the corner
  // `l` of the cell the atoms set off in; lattice points taken from the
  // supercell the operation *landed* on are that image block's already, and
  // carrying them again puts the outline a whole block away from its atoms.
  //
  // Frozen with the atoms, these are also the same lattice points however many
  // operations are applied, so the outline is one set of cells turning rather
  // than a different set each step.
  primCells: number[][];

  unitCellVectors: number[][];

  // Which unit cells the supercell holds, as integer corners in the unit
  // cell's own lattice.
  //
  // A list and not a count of them along each vector: `U->S` is a full matrix,
  // and the cells a sheared one holds are not a block. See `cellsInSupercell`.
  unitCells: number[][];

  superlatticeVectors: number[][];
  cellLines: PrimCellLines;

  // The sets of lattice vectors drawn at the origin, whichever they are.
  drawnVectors: number[][][];

  // Where the whole block has been moved to, in Cartesian coordinates.
  shift: number[];
}) {
  const points = useMemo(() => {
    if (cellLines === "none") {
      return [];
    }

    // The twelve edges of one parallelepiped, each named once by the integer
    // corner it leaves and the direction it runs in -- always from the low
    // corner in that direction, so no edge is named twice.
    const edgesAt = (origin: number[]) => {
      const edges: {corner: number[]; direction: number}[] = [];
      for (const ci of [0, 1]) {
        for (const cj of [0, 1]) {
          for (const ck of [0, 1]) {
            [ci, cj, ck].forEach((component, direction) => {
              if (component === 0) {
                edges.push({
                  corner: [origin[0] + ci, origin[1] + cj, origin[2] + ck],
                  direction,
                });
              }
            });
          }
        }
      }
      return edges;
    };

    // A corner in Cartesian coordinates, as whole multiples of the given
    // vectors, moved with the rest of the block.
    const at = (vectors: number[][], corner: number[]): [number, number, number] =>
      [0, 1, 2].map(
        (d) => shift[d] + corner.reduce((sum, n, i) => sum + n * vectors[i][d], 0),
      ) as [number, number, number];

    // The cells to outline: which origins, and the vectors each is spanned by.
    // The primitive cells are wherever CASM put them; the unit cells are the
    // ones the supercell holds, worked out from `U->S`; the supercell is one
    // cell at the origin.
    const [origins, vectors] =
      cellLines === "primitive"
        ? [primCells, primVectors]
        : cellLines === "unit"
          ? [unitCells, unitCellVectors]
          : [[[0, 0, 0]], superlatticeVectors];

    // An edge is dropped only if one of the vectors drawn at the Cartesian
    // origin lies exactly along it -- same start and same vector.
    //
    // The start has to be tested in Cartesian coordinates, not by looking for
    // the corner whose indices are all zero: once the block has been moved
    // around the origin those are different points, and the corner at the
    // origin is a different one of them, or none of them at all.
    const atOrigin = (point: number[]): boolean =>
      point.every((x) => Math.abs(x) < 1e-9);

    const alreadyDrawn = (direction: number): boolean =>
      drawnVectors.some((set) =>
        set[direction].every(
          (x, i) => Math.abs(x - vectors[direction][i]) < 1e-9,
        ),
      );

    // One edge per (corner, direction) pair, rather than 12 per cell: cells
    // that share a face would otherwise draw its edges twice each, and a
    // translucent line drawn twice is darker than one drawn once.
    const pts: [number, number, number][] = [];
    const seen = new Set<string>();
    for (const origin of origins) {
      for (const {corner, direction} of edgesAt(origin)) {
        const key = `${corner[0]},${corner[1]},${corner[2]},${direction}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const start = at(vectors, corner);
        if (atOrigin(start) && alreadyDrawn(direction)) continue;
        const next = [...corner];
        next[direction] += 1;
        pts.push(start, at(vectors, next));
      }
    }
    return pts;
  }, [
    primVectors,
    primCells,
    unitCellVectors,
    unitCells,
    superlatticeVectors,
    cellLines,
    drawnVectors,
    shift,
  ]);

  if (points.length === 0) {
    return null;
  }

  return (
    <Line
      points={points}
      segments={true}
      color={CELL_COLOR}
      lineWidth={1.0}
      transparent={true}
      opacity={0.7}
    />
  );
}

// The fixed reference lattice, drawn as full-length lines rather than cell by
// cell: a line across the whole block costs the same as one cell's edge, and
// the grid is a background rather than an outline of anything.
function MasterGrid({
  vectors,
  bounds,
}: {
  // The grid's three vectors, in the orientation they had before anything was
  // applied.
  vectors: number[][];

  // The Cartesian box to cover: every corner of it falls inside the grid.
  bounds: {min: number[]; max: number[]} | null;
}) {
  const points = useMemo(() => {
    if (bounds === null || vectors.length !== 3) {
      return [];
    }
    const inverse = invert(latticeMatrix(vectors));
    if (inverse === null) {
      return [];
    }

    // The range of cells the box reaches, in the grid's own coordinates. Taken
    // from all eight corners, since a box in Cartesian coordinates is not one
    // in a triclinic lattice's.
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
          for (let d = 0; d < 3; d++) {
            const x =
              inverse[d][0] * corner[0] +
              inverse[d][1] * corner[1] +
              inverse[d][2] * corner[2];
            low[d] = Math.min(low[d], x);
            high[d] = Math.max(high[d], x);
          }
        }
      }
    }

    const first = low.map((x) => Math.floor(x));
    const last = high.map((x) => Math.ceil(x));
    const count = [0, 1, 2].map((d) => last[d] - first[d] + 1);
    const lines =
      count[1] * count[2] + count[0] * count[2] + count[0] * count[1];
    if (lines > MASTER_GRID_LIMIT) {
      return [];
    }

    const at = (n: number[]): [number, number, number] =>
      [0, 1, 2].map(
        (d) => n[0] * vectors[0][d] + n[1] * vectors[1][d] + n[2] * vectors[2][d],
      ) as [number, number, number];

    const pts: [number, number, number][] = [];
    for (const d of [0, 1, 2]) {
      const [u, v] = [0, 1, 2].filter((other) => other !== d);
      for (let i = first[u]; i <= last[u]; i++) {
        for (let j = first[v]; j <= last[v]; j++) {
          const start = [0, 0, 0];
          start[u] = i;
          start[v] = j;
          start[d] = first[d];
          const end = [...start];
          end[d] = last[d];
          pts.push(at(start), at(end));
        }
      }
    }
    return pts;
  }, [vectors, bounds]);

  if (points.length === 0) {
    return null;
  }

  return (
    <Line
      points={points}
      segments={true}
      color={MASTER_GRID_COLOR}
      lineWidth={1.0}
      transparent={true}
      opacity={0.35}
    />
  );
}

// The background grid: the pattern of the lattice's shadows, drawn flat on a
// plane behind everything else.
//
// Two families of lines, one along each of the two shadows, far enough back to
// be behind the block and run far enough across to pass it on every side. What
// they are drawn from is worked out in `backgroundGrid.ts`; all that is left
// here is where to put them.
function BackgroundGridLines({
  shadows,
  axis,
  bounds,
}: {
  // The two directions the lines run in, in Cartesian coordinates. Both lie in
  // the plane of the screen.
  shadows: number[][];

  // The view axis, out of the screen toward the viewer: a unit vector, and the
  // direction the plane is pushed back along.
  axis: number[];

  // The Cartesian box to cover, as for `MasterGrid`.
  bounds: {min: number[]; max: number[]} | null;
}) {
  const points = useMemo(
    () => backgroundGridLines(shadows, axis, bounds, MASTER_GRID_LIMIT),
    [shadows, axis, bounds],
  );

  if (points.length === 0) {
    return null;
  }

  return (
    <Line
      points={points}
      segments={true}
      color={MASTER_GRID_COLOR}
      lineWidth={1.0}
      transparent={true}
      opacity={0.35}
    />
  );
}

// The two grid vectors drawn on the grid plane, labeled, so that which
// direction is which can be read off the picture.
//
// At the corner of the grid the two run away from, which is off the block on
// the lower left: drawn from the origin they would be behind the atoms, and a
// key is no use where it cannot be seen. They are the shadows rather than the
// vectors themselves, but under a parallel projection those are the same thing
// on screen -- the arrow is as long and points the way the grid line does.
function BackgroundGridKey({
  shadows,
  axis,
  bounds,
  labels,
}: {
  shadows: number[][];
  axis: number[];
  bounds: {min: number[]; max: number[]} | null;
  labels: string[];
}) {
  const corner = useMemo(
    () => backgroundGridKey(shadows, axis, bounds),
    [shadows, axis, bounds],
  );
  if (corner === null) {
    return null;
  }

  return (
    <>
      {shadows.map((shadow, i) => {
        const tip = [0, 1, 2].map((d) => corner[d] + shadow[d]) as [
          number,
          number,
          number,
        ];
        return (
          <group key={i}>
            <Line
              points={[[corner[0], corner[1], corner[2]], tip]}
              color={MASTER_GRID_COLOR}
              lineWidth={2.0}
            />
            <Html position={tip} style={{pointerEvents: "none", userSelect: "none"}}>
              <div
                style={{
                  transform: "translate(6px, -50%)",
                  color: MASTER_GRID_COLOR,
                  fontSize: 12,
                  fontWeight: 600,
                  whiteSpace: "nowrap",
                }}
              >
                {labels[i]}
              </div>
            </Html>
          </group>
        );
      })}
    </>
  );
}

// The grid's three vectors written out, and what they are written in.
//
// In the indices of the lattice the grid is drawn from, which is the one the
// "Lattice" setting names: the grid is a picture of that lattice's points, and
// [1 0 0] beside a line of it is that lattice's first vector. Said in the
// primitive vectors instead, a grid of unit cells would label a cell it draws
// one of with the indices of a cell it does not, and the two vectors typed for
// a chosen cell -- which are that lattice's as well -- would come back as
// different numbers than were asked for.
function backgroundGridSaid(
  grid: BackgroundGrid,
  kind: PrimBackgroundGrid,
): {vectors: string[]; axis: string; cells: string} {
  const said = [grid.vectors[0], grid.vectors[1], grid.axis].map(formatIndices);
  return {
    vectors: [said[0], said[1]],
    axis: said[2],
    // The setting's own words for the lattice, so that what the indices are
    // against is named the way it was chosen.
    cells: BACKGROUND_GRID_LABELS[kind].toLowerCase(),
  };
}

// What the background grid is made of, in a line under the view: the two
// vectors and the row, along with anything about them that is not what was
// asked for -- a cell holding more than one lattice point, or a fall back to
// the finest where the view axes are not directions in the crystal.
function backgroundGridMessage(
  grid: BackgroundGrid | null,
  error: string | null,
  asked: BackgroundGridCell,
  kind: PrimBackgroundGrid,
): string {
  if (grid === null) {
    return error === null ? "" : `no background grid: ${error}`;
  }

  const said = backgroundGridSaid(grid, kind);
  const notes: string[] = [];
  if (asked === "axes" && grid.cell === "finest") {
    notes.push("finest: no lattice row along b1 or b2");
  }
  if (grid.multiplicity !== 1) {
    notes.push(`${grid.multiplicity} lattice points per cell`);
  }

  return (
    `background grid: ${said.vectors[0]}, ${said.vectors[1]}` +
    ` along ${said.axis}, in ${said.cells}` +
    (notes.length === 0 ? "" : ` (${notes.join("; ")})`)
  );
}

// The line a symmetry operation turns the crystal about, drawn across the
// block of cells on screen.
//
// Where it is drawn is a fact about the crystal and not about the block: an
// operation carries crystal sites onto crystal sites, so the crystal filling
// the scene is the same one however many operations have been applied, and the
// line one of them turns about stays exactly where it is while the block spins
// and climbs around it. Nothing here follows `shift` or the applied
// operations, and that is the point.
//
// How far it reaches is measured against the *atoms* -- see `pointsShadow` for
// why, and `axisDrawing` for how big its arrowheads are.
function SymmetryAxisLine({
  axis,
  atoms,
  cellVectors,
  primVectors,
  largestSite,
  shift,
}: {
  axis: SymmetryAxis;

  // The atoms on screen, which is what the line is measured against.
  atoms: number[][];

  // The block, which stands in only when there are no atoms to measure -- an
  // empty prim, or a highlight that has set every site aside.
  cellVectors: number[][];

  // The prim lattice, which is what the arrowheads are sized from -- see
  // `AXIS_HEAD_LENGTH`.
  primVectors: number[][];

  // The radius of the largest site drawn, which the arrowheads keep clear of.
  largestSite: number;

  shift: number[];
}) {
  const drawing = useMemo(() => {
    const shadow =
      pointsShadow(axis, atoms) ?? axisShadow(axis, cellVectors, shift);
    if (shadow === null) {
      return null;
    }
    return axisDrawing(axis, shadow, primVectors, largestSite);
  }, [axis, atoms, cellVectors, shift, primVectors, largestSite]);

  // Which way each arrowhead points, and where its tip is. One at the head of
  // the axis' own direction, which is the end the turn runs counterclockwise
  // about; a half turn has no such end and gets one at each, drawn alike,
  // which reads as the double-headed thing a 2-fold is.
  const heads = useMemo(() => {
    if (drawing === null) {
      return [];
    }
    const [tail, head] = drawing.segment;
    const forward = [0, 1, 2].map((d) => head[d] - tail[d]);
    const length = Math.hypot(forward[0], forward[1], forward[2]);
    if (length < 1e-9) {
      return [];
    }
    const unit = forward.map((x) => x / length) as [number, number, number];
    const both: {tip: [number, number, number]; direction: [number, number, number]}[] =
      [{tip: head, direction: unit}];
    if (!axis.hasSense) {
      both.push({
        tip: tail,
        direction: [-unit[0], -unit[1], -unit[2]],
      });
    }
    return both;
  }, [drawing, axis]);

  if (drawing === null) {
    return null;
  }
  return (
    <>
      <Line points={drawing.segment} color={SYMMETRY_AXIS_COLOR} lineWidth={2.5}/>
      {heads.map((head, i) => (
        <AxisArrowhead
          key={i}
          tip={head.tip}
          direction={head.direction}
          length={drawing.headLength}
          radius={drawing.headRadius}
        />
      ))}
    </>
  );
}

// One arrowhead on a symmetry axis: a cone with its tip at `tip`, pointing
// along `direction`.
//
// It carries the sense of the turn, and it does one more thing besides.
// Looking down the axis is the view a rotation reads best from, and it is also
// the view where a line drawn along that axis disappears into a point -- but
// the cone seen end-on is a filled disc, so the axis still marks its place on
// the screen.
//
// Lit and shaded, with the atoms' own surface, and that is what makes it
// readable as a direction. Flat, a cone is a solid patch of one color, and a
// patch is the same patch whichever way round it is: near end-on -- exactly
// where the aim is hardest to read and where the view often sits -- pointing
// toward the camera and pointing away drew alike. Shaded, the two are told
// apart at a glance, since the light falls across the cone's sides one way and
// flat on its base disc the other, and the highlight sliding around the cone
// says which way it is tilted the rest of the time.
function AxisArrowhead({
  tip,
  direction,
  length,
  radius,
}: {
  tip: number[];
  direction: number[];
  length: number;
  radius: number;
}) {
  const placement = useMemo(() => {
    const along = new THREE.Vector3(
      direction[0],
      direction[1],
      direction[2],
    ).normalize();
    // A cone's geometry runs along +y with its tip at the far end, so the
    // rotation that carries +y onto the axis is what aims it.
    const quaternion = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0.0, 1.0, 0.0),
      along,
    );
    // The geometry is centered on the cone, so the tip lands where it is
    // wanted only once the body is backed off by half its length.
    const position = new THREE.Vector3(tip[0], tip[1], tip[2]).addScaledVector(
      along,
      -0.5 * length,
    );
    return {position, quaternion};
  }, [tip, direction, length]);

  return (
    <mesh position={placement.position} quaternion={placement.quaternion}>
      <coneGeometry args={[radius, length, ARROWHEAD_SEGMENTS]}/>
      <meshStandardMaterial
        color={SYMMETRY_AXIS_COLOR}
        roughness={SURFACE_ROUGHNESS}
        metalness={SURFACE_METALNESS}
      />
    </mesh>
  );
}

// The plane a symmetry operation reflects the crystal across: a mirror's, or a
// glide's with the arrow of its translation lying in it.
//
// Drawn as a translucent patch with its edge picked out, in the color of the
// axis a rotation gets, since an operation has one element or the other and
// never both. Translucent because the plane is a surface the crystal is drawn
// *on both sides of*: a solid one would hide half the block, and the half it
// hid would be the half being carried onto the half left showing.
//
// Where it is drawn is a fact about the crystal, like the axis: nothing here
// follows `shift` or the applied operations. How far it reaches is measured
// against the atoms -- see `planeShadow` for why, and `planeDrawing` for the
// margin it keeps around them.
function SymmetryPlanePatch({
  plane,
  atoms,
  cellVectors,
  primVectors,
  glideAnchor,
  largestSite,
  shift,
}: {
  plane: SymmetryPlane;

  // The atoms on screen, which is what the patch is measured against.
  atoms: number[][];

  // The block, which stands in only when there are no atoms to measure -- an
  // empty prim, or a highlight that has set every site aside.
  cellVectors: number[][];

  // The prim lattice, which the glide's arrowhead is sized from.
  primVectors: number[][];

  // The site a glide's arrow is hung on: the atom that started at the first of
  // the prim's basis, where whatever has been applied has since carried it.
  // See `glideArrow`.
  glideAnchor: number[] | null;

  // The radius of the largest site drawn, which the patch reaches past.
  largestSite: number;

  shift: number[];
}) {
  const drawing = useMemo(
    () =>
      planeDrawing(
        plane,
        atoms.length > 0 ? atoms : blockCorners(cellVectors, shift),
        primVectors,
        largestSite,
        glideAnchor,
      ),
    [plane, atoms, cellVectors, shift, primVectors, largestSite, glideAnchor],
  );

  // The patch is flat, so it is drawn flat -- in the plane's own coordinates,
  // at z = 0 -- and the group is what puts it on the plane. The frame is
  // right-handed with the normal, so this is a rotation and the arrow is not
  // drawn mirrored.
  const placement = useMemo(() => {
    if (drawing === null) {
      return null;
    }
    const {origin, u, w} = drawing;
    const across = new THREE.Vector3(u[0], u[1], u[2]);
    const up = new THREE.Vector3(w[0], w[1], w[2]);
    const quaternion = new THREE.Quaternion().setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        across,
        up,
        new THREE.Vector3().crossVectors(across, up),
      ),
    );
    return {
      position: new THREE.Vector3(origin[0], origin[1], origin[2]),
      quaternion,
    };
  }, [drawing]);

  // The face, as a triangle fan from the first vertex of the outline -- which
  // is a triangulation of it because the outline is convex, being a hull.
  const face = useMemo(() => {
    if (drawing === null) {
      return null;
    }
    const {outline} = drawing;
    const shape = new THREE.Shape();
    shape.moveTo(outline[0][0], outline[0][1]);
    for (const [s, t] of outline.slice(1)) {
      shape.lineTo(s, t);
    }
    shape.closePath();
    return shape;
  }, [drawing]);

  // The rim, closed by repeating the first point.
  const rim = useMemo(() => {
    if (drawing === null) {
      return [];
    }
    const loop = drawing.outline.map(
      ([s, t]) => [s, t, 0.0] as [number, number, number],
    );
    return [...loop, loop[0]];
  }, [drawing]);

  if (drawing === null || placement === null || face === null) {
    return null;
  }
  return (
    <group position={placement.position} quaternion={placement.quaternion}>
      <mesh>
        <shapeGeometry args={[face]}/>
        {/* Unlit, so that the two faces of the plane are the same color: a
            plane has no front and no back, and lighting one side of it would
            say it had. Written to the color buffer and not to the depth
            buffer, so the atoms behind it show through rather than punching a
            hole in it -- three.js draws transparent meshes after the opaque
            ones, so what is in front of the plane still hides it. Offset back
            a touch so the rim drawn on top does not fight it for the same
            depth. */}
        <meshBasicMaterial
          color={SYMMETRY_AXIS_COLOR}
          transparent={true}
          opacity={SYMMETRY_PLANE_OPACITY}
          side={THREE.DoubleSide}
          depthWrite={false}
          polygonOffset={true}
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      <Line points={rim} color={SYMMETRY_AXIS_COLOR} lineWidth={2.5}/>
      {drawing.glide !== null && (
        <>
          {/* The glide's own translation, from the shadow of a site to the
              shadow of the site it carries that one to. What separates a glide
              from a mirror is this and nothing else, so it is drawn at the
              crystal's scale and in full, among the atoms it is read
              between. */}
          <Line
            points={drawing.glide.map(([s, t]) => [s, t, 0.0])}
            color={SYMMETRY_AXIS_COLOR}
            lineWidth={2.5}
          />
          <AxisArrowhead
            tip={[drawing.glide[1][0], drawing.glide[1][1], 0.0]}
            direction={[
              drawing.glide[1][0] - drawing.glide[0][0],
              drawing.glide[1][1] - drawing.glide[0][1],
              0.0,
            ]}
            length={drawing.headLength}
            radius={drawing.headRadius}
          />
        </>
      )}
    </group>
  );
}

// The point a symmetry operation carries the crystal through: the center of
// the inversion, or of the inversion that finishes a rotoinversion once its
// turn is done. Drawn as an open circle, in the color of the axis it sits on.
//
// Turned to face the camera, so it is a circle from every direction. A ring
// fixed in the crystal would be seen edge-on from somewhere -- and edge-on is
// exactly where an axis is a point and a mark on it is most needed, since that
// is the view a turn reads best from. Facing the camera also keeps a site at
// the same place inside the ring rather than crossed by it, whichever way the
// crystal is turned.
//
// Where it is drawn is a fact about the crystal, like the axis: it does not
// follow the block, and the travelling atoms converge on it.
function InversionPointMark({
  point,
  primVectors,
  largestSite,
}: {
  point: number[];

  // The prim lattice, which the mark is sized from -- see
  // `INVERSION_MARK_RADIUS`.
  primVectors: number[][];

  // The radius of the largest site drawn, which the mark has to clear.
  largestSite: number;
}) {
  const circle = useMemo(() => {
    const scale = cellScale(primVectors);
    const radius = Math.max(
      INVERSION_MARK_RADIUS * scale,
      INVERSION_MARK_CLEARANCE * largestSite,
    );
    const points: [number, number, number][] = [];
    for (let i = 0; i <= INVERSION_MARK_SEGMENTS; i++) {
      const a = (2.0 * Math.PI * i) / INVERSION_MARK_SEGMENTS;
      points.push([radius * Math.cos(a), radius * Math.sin(a), 0.0]);
    }
    return points;
  }, [primVectors, largestSite]);

  return (
    <Billboard position={[point[0], point[1], point[2]]}>
      {/* The width the axis is drawn at: the two are one symmetry element
          between them and should read as drawn by the same hand. */}
      <Line points={circle} color={SYMMETRY_AXIS_COLOR} lineWidth={2.5}/>
    </Billboard>
  );
}

// The lattice vectors a, b, c, labeled, drawn from the Cartesian origin.
//
// The origin and not the corner of the drawn block, which are the same point
// only until the block is moved around the origin. Then they part, and the
// origin is the one worth marking: it is where the symmetry acts, and the
// three vectors leaving it are what say which way the crystal axes run.
function LatticeVectors({
  vectors,
  labels,
}: {
  vectors: number[][];
  labels: string[];
}) {
  return (
    <>
      {vectors.map((v, i) => (
        <group key={i}>
          <Line
            points={[
              [0, 0, 0],
              [v[0], v[1], v[2]],
            ]}
            color={LATTICE_VECTOR_COLORS[i]}
            lineWidth={2.5}
          />
          <Html
            position={[v[0], v[1], v[2]]}
            style={{pointerEvents: "none", userSelect: "none"}}
          >
            <div
              style={{
                transform: "translate(6px, -50%)",
                color: LATTICE_VECTOR_COLORS[i],
                fontSize: 13,
                fontWeight: 600,
              }}
            >
              {labels[i]}
            </div>
          </Html>
        </group>
      ))}
    </>
  );
}

// What carries the camera's orientation out of the canvas, where it is known,
// to whatever is showing it: the a, b, c dial laid over the view, and the
// page's readout of the current view axes.
//
// Those are redrawn by writing to the DOM rather than through React state:
// `frameloop="demand"` draws a frame on every change of view, and re-rendering
// at that rate would rebuild the whole block of sites alongside a widget the
// size of a postage stamp and nine numbers of text.
//
// The camera's orientation is all that is published, because it is all either
// one needs: the view axes are its columns, which is to say the camera's own
// right, up, and backward directions.
export interface CameraOrientationLink {
  // The camera's orientation as of the last frame drawn.
  quaternion: THREE.Quaternion;

  // Where it stands, as of the last time it moved: the point it looks at, and
  // the world height it takes in there -- a pan and a zoom, which the
  // orientation says nothing about. `viewHeight` is 0 until the camera has
  // been placed for the first time.
  //
  // Not published to the subscribers below, which follow the orientation for a
  // readout drawn every frame. These are read when something asks, which is
  // when the view is being written down.
  target: THREE.Vector3;
  viewHeight: number;

  subscribers: Set<(quaternion: THREE.Quaternion) => void>;
}

export function makeCameraOrientationLink(): CameraOrientationLink {
  return {
    quaternion: new THREE.Quaternion(),
    target: new THREE.Vector3(),
    viewHeight: 0,
    subscribers: new Set(),
  };
}

// Follow the camera's orientation, starting from where it is now.
//
// Returns the function that stops following, so this is the body of an effect:
// `useEffect(() => subscribeToCameraOrientation(link, draw), [...])`.
export function subscribeToCameraOrientation(
  link: CameraOrientationLink,
  subscriber: (quaternion: THREE.Quaternion) => void,
): () => void {
  link.subscribers.add(subscriber);
  // The camera may not move again -- a new prim, or a panel opened while the
  // view is left alone -- so do not wait for a frame to draw the first time.
  subscriber(link.quaternion);
  return () => {
    link.subscribers.delete(subscriber);
  };
}

// The view axes as the camera has them: b1 to the right on screen, b2 up, and
// b3 out of the screen toward the viewer, in Cartesian coordinates.
//
// Read from the camera's orientation rather than from `camera.up`, which is
// only the world direction OrbitControls keeps upright and is not the vertical
// of the screen once the view has been orbited.
export function viewAxesFromCamera(quaternion: THREE.Quaternion): ViewAxes {
  const basis = new THREE.Matrix4().makeRotationFromQuaternion(quaternion);
  const columns = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  basis.extractBasis(columns[0], columns[1], columns[2]);
  const [b1, b2, b3] = columns.map(
    (v) => [v.x, v.y, v.z] as [number, number, number],
  );
  return {b1, b2, b3};
}

// Publishes the camera's orientation, once per frame in which it changed.
// Draws nothing itself.
function ReportCameraOrientation({link}: { link: CameraOrientationLink }) {
  const camera = useThree((state) => state.camera);
  const invalidate = useThree((state) => state.invalidate);

  // A subscriber mounted with nothing drawn in it needs a frame to fill it in.
  // Every frame after this one comes from the view changing.
  useEffect(() => {
    invalidate();
  }, [invalidate]);

  useFrame(() => {
    if (link.quaternion.equals(camera.quaternion)) {
      return;
    }
    link.quaternion.copy(camera.quaternion);
    for (const subscriber of link.subscribers) {
      subscriber(link.quaternion);
    }
  });

  return null;
}

// The lattice vectors a, b, c as a dial in the corner of the view, next to the
// Cartesian axes drawn there by `GizmoHelper`.
//
// Each vector is drawn as a spoke pointing the way it points on screen: its
// direction in the camera's frame, dropping the depth component, so it
// foreshortens as it turns toward or away from the viewer just as the
// Cartesian axes beside it do. Lengths are to scale with each other, with the longest vector
// filling the dial, so a cell that is long in one direction looks it.
function LatticeAxesDial({
  vectors,
  labels,
  colors = LATTICE_VECTOR_COLORS,
  slot,
  link,
}: {
  // The vectors to draw, in Cartesian coordinates, as rows. Two or three of
  // them: the background grid has only two.
  vectors: number[][];

  // What each is called, in the same order.
  labels: string[];

  // What each is drawn in, in the same order. The lattice vector colors unless
  // given, which is what the cells' own vectors are drawn in elsewhere.
  colors?: string[];

  // Which dial this is, counting from the gizmo leftward. More than one set of
  // vectors can be shown at once, and they stand in a row.
  slot: number;

  link: CameraOrientationLink;
}) {
  const lineRefs = useRef<(SVGLineElement | null)[]>([]);
  const labelRefs = useRef<(SVGTextElement | null)[]>([]);

  // The vectors in the dial's own units: direction from the lattice, length
  // relative to the longest of them.
  const spokes = useMemo(() => {
    const drawn = vectors.map((v) => new THREE.Vector3(v[0], v[1], v[2]));
    const longest = Math.max(...drawn.map((v) => v.length()));
    return drawn.map((v) =>
      v.clone().multiplyScalar(longest > 0 ? DIAL_RADIUS / longest : 0),
    );
  }, [vectors]);

  useLayoutEffect(() => {
    const center = DIAL_SIZE / 2;
    const inverse = new THREE.Quaternion();
    const spoke = new THREE.Vector3();

    const draw = (quaternion: THREE.Quaternion) => {
      // Into the camera's frame, where +x is right and +y is up on screen.
      // SVG's y runs the other way.
      inverse.copy(quaternion).invert();

      for (let i = 0; i < spokes.length; i++) {
        spoke.copy(spokes[i]).applyQuaternion(inverse);
        const x = center + spoke.x;
        const y = center - spoke.y;

        // The label sits past the tip, further out along the same direction on
        // screen. A vector pointing straight at the viewer has no direction on
        // screen, and its label stays at the tip.
        const onScreen = Math.hypot(spoke.x, spoke.y);
        const offset = onScreen > 1e-6 ? DIAL_LABEL_OFFSET / onScreen : 0;

        const line = lineRefs.current[i];
        if (line) {
          line.setAttribute("x2", String(x));
          line.setAttribute("y2", String(y));
        }
        const label = labelRefs.current[i];
        if (label) {
          label.setAttribute("x", String(x + offset * spoke.x));
          label.setAttribute("y", String(y - offset * spoke.y));
        }
      }
    };

    return subscribeToCameraOrientation(link, draw);
  }, [spokes, link]);

  const center = DIAL_SIZE / 2;

  return (
    <div
      style={{
        position: "absolute",
        // Clear of the gizmo, and centered on it. A second set of vectors
        // stands a dial's width further left again.
        right:
          GIZMO_MARGIN +
          GIZMO_RADIUS +
          DIAL_GAP +
          slot * (DIAL_SIZE + DIAL_GAP),
        bottom: GIZMO_MARGIN - DIAL_SIZE / 2,
        width: DIAL_SIZE,
        height: DIAL_SIZE,
        // The view is dragged to rotate, and the dial is in the way of that.
        pointerEvents: "none",
        userSelect: "none",
      }}
    >
      <svg width={DIAL_SIZE} height={DIAL_SIZE}>
        {/* The extent the longest vector reaches, so a spoke can be seen to
            be foreshortened rather than short. */}
        <circle
          cx={center}
          cy={center}
          r={DIAL_RADIUS}
          fill="none"
          stroke={CELL_COLOR}
          strokeOpacity={0.3}
        />
        {spokes.map((_, i) => (
          <g key={i}>
            <line
              ref={(node) => {
                lineRefs.current[i] = node;
              }}
              x1={center}
              y1={center}
              x2={center}
              y2={center}
              stroke={colors[i]}
              strokeWidth={2}
              strokeLinecap="round"
            />
            <text
              ref={(node) => {
                labelRefs.current[i] = node;
              }}
              x={center}
              y={center}
              fill={colors[i]}
              fontSize={12}
              fontWeight={600}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {labels[i]}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

// --- Atoms in motion ---
//
// Applying a symmetry operation moves every atom to a new place, and the atoms
// are shown travelling there rather than arriving there. `siteMotion.ts` works
// out the path; what is here is the running of it.
//
// The atoms are let out of the cell they started in. They are drawn wrapped
// inside the cell that is outlined, so a wrapped atom and the operation's
// image of it are at opposite faces, and holding them inside would tear the
// structure apart at every face it crosses. Instead the structure moves as a
// rigid whole, leaving the outline behind it; the outline catches up when the
// supercell the operation landed on arrives from the server, which is after
// the atoms have stopped.

// A motion in progress: the path, and when the atoms set off along it.
interface MotionRun {
  motion: SiteMotion;

  // From `performance.now()`, which is monotonic -- unlike the clock r3f keeps,
  // which only advances on the frames a demand-driven canvas draws.
  startMs: number;

  // Set once the atoms have arrived, so that the arrival is reported once and
  // no further frames are asked for.
  finished: boolean;

  // Set when the atoms the run set off with have been replaced, which leaves
  // it nothing to show. The run is *not* discarded: its end still has to be
  // reported, or a caller waiting to hear that the atoms have arrived waits
  // forever.
  stale: boolean;
}

type MotionRunRef = React.MutableRefObject<MotionRun | null>;

// How far along the path the atoms are now, or null when they are at rest --
// which a stale run also is, its atoms being drawn where the server put them.
function motionProgress(run: MotionRun | null): number | null {
  if (run === null || run.stale) {
    return null;
  }
  const elapsed = performance.now() - run.startMs;
  return Math.min(Math.max(elapsed / run.motion.durationMs, 0.0), 1.0);
}

// Keeps the frames coming while a motion runs, and says when it is over.
// Draws nothing itself.
//
// The canvas is drawn on demand, so an animation is not something that happens
// on its own: every frame of it has to ask for the next one. This is the only
// thing that asks -- the meshes below merely write to their buffers on the
// frames that result.
function SiteMotionDriver({
  motion,
  motionRef,
  onMotionEnd,
}: {
  motion: SiteMotion | null;
  motionRef: MotionRunRef;
  onMotionEnd?: () => void;
}) {
  const invalidate = useThree((state) => state.invalidate);

  // Through a ref, so that a caller passing a fresh closure every render does
  // not restart the motion.
  const endRef = useRef(onMotionEnd);
  endRef.current = onMotionEnd;

  // A new motion object sets the atoms off; the same one again does nothing,
  // which is what lets a caller hold one in state across other changes.
  useEffect(() => {
    if (motion === null) {
      return;
    }
    motionRef.current = {
      motion,
      startMs: performance.now(),
      finished: false,
      stale: false,
    };
    invalidate();
  }, [motion, motionRef, invalidate]);

  useFrame(() => {
    const run = motionRef.current;
    if (run === null || run.finished) {
      return;
    }
    // A stale run ends now rather than running out its time: there is nothing
    // left of it to watch, and whatever is waiting on it should not be held up
    // for the remainder of a path that is no longer on screen.
    if (run.stale || performance.now() - run.startMs >= run.motion.durationMs) {
      run.finished = true;
      endRef.current?.();
    }
    // Even on the frame that finishes: one more frame is drawn with the
    // progress clamped to 1, so the atoms are left exactly where they landed
    // whatever order the frame callbacks ran in.
    invalidate();
  });

  return null;
}

// Place one sphere per item, at rest or partway through a motion.
//
// The sites and the outlines around the highlighted ones are two meshes over
// the same atoms, so they share this: it is what keeps an outline on its atom
// while the atoms are moving.
//
// The same loop serves both cases. An effect writes the positions whenever
// what is drawn changes, and a frame callback rewrites them while a motion is
// running -- with the motion's affine applied when there is one, which costs
// one matrix for the frame and one matrix-vector product per atom.
function useInstancePlacement(
  meshRef: React.RefObject<THREE.InstancedMesh>,
  items: DrawnSite[],
  radii: number[],
  motionRef: MotionRunRef,
) {
  const invalidate = useThree((state) => state.invalidate);

  // What was last written, so that frames drawn for some other reason -- the
  // view being orbited while the atoms rest at the end of a motion -- do not
  // rewrite every instance matrix to the values already there.
  const writtenRef = useRef<number | null>(null);

  const write = useCallback(
    (t: number | null) => {
      const mesh = meshRef.current;
      if (!mesh) {
        return;
      }

      const run = motionRef.current;
      const moving = t !== null && run !== null;
      const affine = new THREE.Matrix4();
      if (moving) {
        const a = siteMotionAffine(run!.motion, t!);
        affine.set(
          a[0], a[1], a[2], a[3],
          a[4], a[5], a[6], a[7],
          a[8], a[9], a[10], a[11],
          0.0, 0.0, 0.0, 1.0,
        );
      }

      const matrix = new THREE.Matrix4();
      const position = new THREE.Vector3();
      for (let i = 0; i < items.length; i++) {
        const x = items[i].coordinate_cart;
        position.set(x[0], x[1], x[2]);
        if (moving) {
          position.applyMatrix4(affine);
        }
        const radius = radii[i];
        matrix.makeScale(radius, radius, radius);
        matrix.setPosition(position);
        mesh.setMatrixAt(i, matrix);
      }

      mesh.instanceMatrix.needsUpdate = true;
      // The atoms travel out of the block they started in, so the bounds have
      // to travel with them: a stale bounding sphere has the whole mesh culled
      // as it leaves, and leaves it unhoverable where it arrives.
      mesh.computeBoundingSphere();
      writtenRef.current = t;
    },
    [meshRef, items, radii, motionRef],
  );

  // The scene is only drawn on demand, and this wrote to the mesh behind
  // react-three-fiber's back: without the invalidate, a change with no visible
  // cause of its own -- a size slider, a different coloring -- would not appear
  // until something else happened to draw a frame.
  useEffect(() => {
    write(motionProgress(motionRef.current));
    invalidate();
  }, [write, invalidate, motionRef]);

  useFrame(() => {
    const t = motionProgress(motionRef.current);
    if (t === null || t === writtenRef.current) {
      return;
    }
    write(t);
  });
}

// Every drawn site, as one instanced sphere mesh.
//
// One mesh keeps the draw call count independent of the number of cells drawn,
// and gives the hover test an `instanceId` directly.
function Sites({
  siteDraw,
  drawn,
  highlighting,
  markerScale,
  unhighlightedScale,
  motionRef,
  hoverEnabled,
  onHover,
  onPick,
}: {
  siteDraw: SiteDrawParams[];
  drawn: DrawnSite[];
  // Whether anything is highlighted at all. With nothing highlighted, no site
  // is set aside: everything keeps its own color and size, rather than every
  // site being drawn as if selected.
  highlighting: boolean;
  markerScale: number;
  unhighlightedScale: number;
  motionRef: MotionRunRef;
  hoverEnabled: boolean;
  onHover: (index: number | null) => void;

  // Double-clicked, and meant: the site the view is to turn about.
  onPick: (index: number) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  // `sublattice` is the site's index in the prim basis, so it indexes the
  // per-site parameters directly.
  const radii = useMemo(
    () =>
      drawn.map((item) => {
        const params = siteDraw[item.drawIndex];
        const isSetAside = highlighting && !params.isHighlighted;
        return params.radius * markerScale * (isSetAside ? unhighlightedScale : 1.0);
      }),
    [drawn, siteDraw, highlighting, markerScale, unhighlightedScale],
  );

  useInstancePlacement(meshRef, drawn, radii, motionRef);

  // Colors, which no motion changes: an operation of the prim's symmetry
  // carries a site onto one that allows the same occupants, so the atoms keep
  // their colors as they travel.
  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }
    for (let i = 0; i < drawn.length; i++) {
      mesh.setColorAt(i, siteDraw[drawn[i].drawIndex].color);
    }
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    invalidate();
  }, [siteDraw, drawn, invalidate]);

  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(event.instanceId === undefined ? null : event.instanceId);
  };

  const handlePick = (event: ThreeEvent<MouseEvent>) => {
    event.stopPropagation();
    if (event.delta > CLICK_SLOP || event.instanceId === undefined) {
      return;
    }
    onPick(event.instanceId);
  };

  return (
    <instancedMesh
      ref={meshRef}
      // `args` sizes the buffers, so remount when the count changes.
      key={drawn.length}
      args={[undefined, undefined, drawn.length]}
      onPointerMove={hoverEnabled ? handleMove : undefined}
      onPointerOut={hoverEnabled ? () => onHover(null) : undefined}
      // Picking is offered whatever the block size, where hovering is not.
      // The two cost differently: hovering raycasts on every pointer move,
      // and this raycasts once, on a press that was asked for. r3f only
      // raycasts a mesh for a pointer *move* if it carries a move handler, so
      // above `HOVER_LIMIT` -- where there is none -- a pointer merely
      // crossing the drawing still costs nothing.
      onDoubleClick={handlePick}
    >
      <sphereGeometry args={sphereArgs(drawn.length)}/>
      <meshStandardMaterial
        roughness={SURFACE_ROUGHNESS}
        metalness={SURFACE_METALNESS}
      />
    </instancedMesh>
  );
}

// The outline around each highlighted site.
//
// A stroke is a 2-D notion, so what stands in for the Bokeh view's `line_color`
// here is a shell: a slightly larger sphere at the same place, drawn inside out
// -- only its back faces -- in the highlight color. The site's own sphere hides
// all of it but the rim, which reads as an outline from any direction and,
// because it is part of the scene, is occluded by whatever is in front of it.
//
// Only the highlighted sites are in this mesh, so nothing is drawn at all when
// nothing is highlighted.
function HighlightOutlines({
  siteDraw,
  drawn,
  markerScale,
  highlightColor,
  outlineWidth,
  motionRef,
}: {
  siteDraw: SiteDrawParams[];
  drawn: DrawnSite[];
  markerScale: number;
  highlightColor: string;
  outlineWidth: number;
  motionRef: MotionRunRef;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);

  const outlined = useMemo(
    () => drawn.filter((item) => siteDraw[item.drawIndex].isHighlighted),
    [drawn, siteDraw],
  );

  // The shell's radius: the site it encloses, plus the outline's own width.
  //
  // **Added, not multiplied.** The width is an absolute one in Angstroms and
  // does not depend on the size of what it surrounds, which is how a line
  // width works everywhere else. A fraction of the radius was the first
  // version and it failed in the case the outline exists for: shrinking the
  // markers is how a dense block is made readable, and it shrank the highlight
  // by exactly the same factor -- so the two sliders pulled against each other
  // and the highlight thinned away just as more of the crystal came into view.
  //
  // A highlighted site is never the one `unhighlightedScale` shrinks, so the
  // marker's own size here is `radius * markerScale` and nothing else.
  const radii = useMemo(
    () =>
      outlined.map(
        (item) => siteDraw[item.drawIndex].radius * markerScale + outlineWidth,
      ),
    [outlined, siteDraw, markerScale, outlineWidth],
  );

  useInstancePlacement(meshRef, outlined, radii, motionRef);

  // Nothing to outline, an outline of no width, or no markers at all.
  //
  // The last two are settings and not edge cases. With the width at zero the
  // darkened fill is the whole of what marks a highlighted site, and that has
  // to be caught here rather than drawn: a shell of exactly the site's own
  // radius is two surfaces in one place, and what that looks like is not "no
  // outline" but the site flickering between two colors as the camera moves.
  //
  // With the marker size at zero the outline goes too, though an absolute
  // width would still give it a radius. `Site size 0.00x` means no markers
  // are drawn, and a shell with no site inside it is not an outline anyway --
  // it is a disc of the highlight color where an atom used to be.
  if (outlined.length === 0 || outlineWidth <= 0 || markerScale <= 0) {
    return null;
  }

  return (
    <instancedMesh
      ref={meshRef}
      // `args` sizes the buffers, so remount when the count changes.
      key={outlined.length}
      args={[undefined, undefined, outlined.length]}
      // The shell sits over the site it outlines, so leave hovering to the
      // site itself.
      raycast={() => null}
    >
      {/* The same tessellation as the sites, so the rim is an even width. */}
      <sphereGeometry args={sphereArgs(drawn.length)}/>
      <meshBasicMaterial color={highlightColor} side={THREE.BackSide}/>
    </instancedMesh>
  );
}

// The center of the drawn cells, and the distance from it to the farthest
// corner. The camera is framed on these, so the block of cells stays in view
// however many are drawn.
function framing(
  superlatticeVectors: number[][],
  shift: number[],
): { center: [number, number, number]; radius: number } {
  const [A, B, C] = superlatticeVectors;
  const center: [number, number, number] = [0, 0, 0];
  for (let d = 0; d < 3; d++) {
    center[d] = shift[d] + 0.5 * (A[d] + B[d] + C[d]);
  }

  // The eight corners of the supercell, which for a sheared one are not those
  // of a box: the farthest is found rather than assumed.
  let r2 = 0.0;
  for (const i of [0, 1]) {
    for (const j of [0, 1]) {
      for (const k of [0, 1]) {
        let d2 = 0.0;
        for (let d = 0; d < 3; d++) {
          const x = shift[d] + i * A[d] + j * B[d] + k * C[d] - center[d];
          d2 += x * x;
        }
        r2 = Math.max(r2, d2);
      }
    }
  }

  return {center, radius: Math.sqrt(r2)};
}

// Put the camera where `viewRef` says, fitting the drawn cells first if the
// view is being started over.
//
// The view is started over only when `fitKey` changes -- a different prim, or
// the Reset view button -- and then looks along +x_2 with +x_3 up, so +x_1 runs
// to the right, the same orientation as the k-point view and as the default
// view basis on the Bokeh side. Every other reason this runs restores the view
// as it was: a change to the number of cells leaves the camera exactly where it
// is and only re-derives the clipping planes, and a change of projection is
// given the same direction, target, and apparent size on the camera that
// replaces the old one.
//
// Axes waiting in `axesRef` are the third way in: they aim the view along
// given directions while leaving what it is looking at, and how much of it it
// takes in, alone.
//
// A layout effect, not an effect: a new camera from a projection switch starts
// at its own default position, and this has to move it before anything is drawn
// with it.
function FrameCamera({
  center,
  radius,
  fitKey,
  applyToken,
  axesRef,
  standRef,
  controlsRef,
  viewRef,
}: {
  center: [number, number, number];
  radius: number;
  fitKey: string;
  // Bumped to ask for axes or a stand waiting in the refs below to be applied.
  applyToken: number;
  axesRef: React.MutableRefObject<ViewAxes | null>;
  standRef: React.MutableRefObject<CameraStand | null>;
  controlsRef: React.MutableRefObject<any>;
  viewRef: React.MutableRefObject<CameraView | null>;
}) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const fittedRef = useRef<string | null>(null);

  // The camera this last placed. A change of projection replaces the camera
  // object outright, and the one that arrives is at its own default position
  // with nothing worth reading off it; any other run is the same camera, still
  // wherever it was left.
  const placedRef = useRef<THREE.Camera | null>(null);

  useLayoutEffect(() => {
    const controls = controlsRef.current;

    // Flush any momentum left over from a drag first. OrbitControls keeps a
    // damped `sphericalDelta` and applies it on the next update, which would
    // otherwise be added on top of the camera placed just below and leave the
    // view slightly off axis.
    let damping = false;
    if (controls) {
      damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
    }

    const needsFit = fittedRef.current !== fitKey || viewRef.current === null;
    let view = needsFit
      ? fitView(
          center,
          radius,
          size,
          new THREE.Vector3(...INITIAL_VIEW_DIRECTION),
          new THREE.Vector3(...INITIAL_UP),
        )
      : viewRef.current!;
    fittedRef.current = fitKey;

    const sameCamera = placedRef.current === camera;
    placedRef.current = camera;

    // Where the camera is now beats where it was last recorded.
    //
    // Not everything that moves the camera says so: the orientation gizmo
    // tweens it directly and never fires the controls' end event, so the
    // recorded view is left behind the moment it is used. Restoring that view
    // here would undo the gizmo -- which is what turned the view back on its
    // own when an operation was applied after aiming with it. Only the height
    // taken in is kept as recorded, so that resizing the window still holds
    // the apparent size rather than the zoom.
    if (!needsFit && sameCamera && controls) {
      const live = readView(
        camera,
        controls.target as THREE.Vector3,
        size.height,
      );
      view = {
        ...view,
        direction: live.direction,
        up: live.up,
        target: live.target,
        distance: live.distance,
      };
    }

    // Axes asked for turn the view to face them: b3 is where the camera looks
    // from and b2 is which way is up, which leaves b1 running to the right.
    // The target and the height taken in are kept, so aiming the view does not
    // undo a pan or a zoom.
    const axes = axesRef.current;
    if (axes !== null) {
      axesRef.current = null;
      view = {
        ...view,
        direction: new THREE.Vector3(...axes.b3).normalize(),
        up: new THREE.Vector3(...axes.b2).normalize(),
      };
    }

    // Where it is to stand, when that has been asked for as well: the pan and
    // the zoom, which putting a whole view back needs and aiming does not
    // touch. After the axes, so that a view handed in whole arrives whole.
    const stand = standRef.current;
    if (stand !== null) {
      standRef.current = null;
      view = {
        ...view,
        target: new THREE.Vector3(stand.target[0], stand.target[1], stand.target[2]),
        viewHeight: stand.height,
      };
    }

    viewRef.current = view;

    const perspective = camera as THREE.PerspectiveCamera;
    const orthographic = camera as THREE.OrthographicCamera;

    // What `viewHeight` costs in distance depends on the camera: a perspective
    // camera has to stand where that much of the scene fits in its field of
    // view, while an orthographic camera takes in the same height from
    // anywhere and only has to stand clear of the cells it is looking at.
    const distance = perspective.isPerspectiveCamera
      ? view.viewHeight / 2.0 / Math.tan((perspective.fov * Math.PI) / 360.0)
      : Math.max(view.distance, radius * 3.0);

    // `up` must be set before the controls update: OrbitControls derives its
    // spherical coordinates from it, so this is what makes +x_3 the vertical
    // axis to orbit about rather than the three.js default of +x_2.
    camera.up.copy(view.up);
    camera.position.copy(
      view.target.clone().addScaledVector(view.direction, distance),
    );

    if (orthographic.isOrthographicCamera) {
      // r3f sizes an orthographic frustum in pixels, so `height / zoom` is the
      // world height it takes in.
      orthographic.zoom = size.height / view.viewHeight;
    }

    // Wide enough for the whole block however the view is placed: zoomed in
    // close, most of the cells are behind the camera's target, and they must
    // still be within the far plane.
    const reach = (distance + 2.0 * radius) * 4.0;
    if (orthographic.isOrthographicCamera) {
      // Centered on the camera, so nothing in the viewport is clipped by depth.
      //
      // A parallel projection has no vanishing point: where the camera stands
      // changes nothing about the image, only which slab of the world is
      // drawn. That makes a near plane in front of it pure loss -- and a loss
      // there is unrecoverable, because an orthographic zoom changes the
      // camera's `zoom` and not its position, so a structure that has passed
      // the near plane cannot be zoomed back to. A screw walks the block one
      // cell along its axis every couple of applications and the camera does
      // not follow, so it walks out through that plane and does not come back.
      //
      // The cost is that an atom behind the camera is drawn but cannot be
      // hovered: three.js starts an orthographic pick ray at the middle of the
      // slab, which is the camera itself.
      camera.near = -reach;
      camera.far = reach;
    } else {
      // A perspective camera has no such freedom -- what is behind it is
      // behind it -- and zooming out dollies it back, which is the way out.
      camera.near = Math.max(distance * 0.01, 1e-4);
      camera.far = reach;
    }

    camera.lookAt(view.target);
    camera.updateProjectionMatrix();

    if (controls) {
      controls.target.copy(view.target);
      controls.update();
      controls.enableDamping = damping;
    }

    // Moving the camera is another change react-three-fiber did not make
    // itself, so it has to be told to draw.
    invalidate();
  }, [
    center[0],
    center[1],
    center[2],
    radius,
    fitKey,
    applyToken,
    axesRef,
    standRef,
    camera,
    controlsRef,
    viewRef,
    invalidate,
    size.width,
    size.height,
  ]);

  return null;
}

export interface PrimStructureViewProps {
  geometry: PrimGeometryData | null;

  // The unit cells to draw, as (i, j, k) multiples of the lattice vectors.
  // These come from the server, which asks CASM which cells a supercell holds;
  // an empty list draws nothing.
  latticePoints?: number[][];

  // A translation per drawn site instead, where the sites were brought inside
  // the supercell. See `SITE_PLACEMENT_FOR_CELL_LINES`.
  siteLatticePoints?: number[][] | null;

  // The cells the *atoms* are drawn from, when those are not the cells the
  // server now describes. The two part once an operation has been applied: the
  // atoms are carried from the block they set off in, while `latticePoints`
  // becomes the supercell the operation landed on. Defaults to
  // `latticePoints`, which is what they are until anything is applied.
  //
  // The primitive cell outline is drawn from these too, since it is turned
  // with the atoms and so must be counted from the same block; the unit cell
  // and the supercell outlines need no lattice points at all, being drawn from
  // the vectors the server sends for the cell that was landed on.
  siteCellPoints?: number[][] | null;

  // The periodic images that close the cells drawn, from the same block the
  // atoms come from. Null draws none, which is how the option is turned off:
  // nothing else about the drawing changes with it.
  //
  // They are drawn as atoms, because that is what they are -- same size, same
  // color, same hover, and carried by `siteTransform` alongside the sites.
  // Which images there are is settled with the block, before any operation is
  // applied, and never asked again: the question is which sites lie on a face
  // of a cell, and after a screw or a glide has carried the atoms a fraction
  // of a cell off the lattice there is no longer an answer that agrees with
  // the outline. Frozen, they simply travel with the atoms they belong to.
  ghosts?: GhostSites | null;

  // S = U m, the superlattice vectors, in Cartesian coordinates, as rows. The
  // outline and the camera framing are taken from these.
  superlatticeVectors?: number[][];

  // Which cell edges to draw.
  cellLines?: PrimCellLines;

  // Which fixed reference lattice to draw behind them, if any. See
  // `PrimMasterGrid`.
  masterGrid?: PrimMasterGrid;

  // Which lattice to draw flat behind the structure as a background grid, if
  // any. See `PrimBackgroundGrid`.
  //
  // Worked out when the view axes are set, and whenever this changes, from
  // wherever the view is looking then; there is no grid unless it is looking
  // along a row of that lattice's points. Turning the view away takes it down
  // again, since what it is a picture of is that one direction of view.
  backgroundGrid?: PrimBackgroundGrid;

  // Which two lattice vectors to draw it from. See `BackgroundGridCell`.
  backgroundGridCell?: BackgroundGridCell;

  // The two vectors to draw it from when the cell is "chosen", as whole
  // indices in the lattice `backgroundGrid` names -- which is how the readout
  // says them, and how its lines and labels are counted.
  backgroundGridChosen?: number[][];

  // Where the two vectors are shown, as for `latticeVectors`: as a key at the
  // corner of the grid, not shown, or as a dial in the corner of the view.
  backgroundGridVectors?: PrimLatticeVectors;

  // Changing this starts the grid over, so that it covers only where the
  // drawing has been since. "Reset view" does the same; this is for the
  // caller's "Reset position", which the view knows nothing about.
  gridReset?: number;

  // Changing this puts the camera back where it was framed: "Reset view".
  //
  // A token and not a call, for the same reason `gridReset` is one -- a press
  // is not a state to hold, and a number that has gone up is the only thing a
  // pure render can be told a press by. The button itself is in the bar above
  // the drawing, which the view does not draw: it acts on the whole view
  // rather than on anything inside it.
  viewReset?: number;

  // Told how much is drawn, whenever that changes: the counts the chips above
  // the view carry.
  //
  // Reported outward rather than worked out again by the caller. What is
  // drawn is this file's own expansion of the basis over the drawn cells with
  // the periodic images appended, so a page that counted them itself would be
  // repeating `makeDrawnSites` to arrive at the same three numbers.
  onCounts?: (counts: PrimDrawnCounts) => void;

  // How many prim cells to move the whole drawn block by -- sites, cell edges
  // and lattice vectors alike. Whole cells, so every site stays a site of the
  // crystal; `centeringCellShift` is what gives the one that brings the
  // Cartesian origin to the middle of the cell.
  cellShift?: number[];

  // The operation the sites have been carried by, if any: an atom of the
  // block described by `siteCellPoints` is drawn at `matrix x + translation`.
  // The cell edges turn with it, being drawn from turned vectors over the same
  // block, but they do not take up a translation of a fraction of a cell --
  // which is what leaves a screw's or a glide's atoms standing off the corners
  // they started on.
  siteTransform?: {matrix: number[][]; translation: number[]};

  // The same run of operations `siteTransform` carries the sites by, read as
  // a `SiteCoordinateRepData` instead of a Cartesian matrix and translation --
  // the exact counterpart, composed the same way. Applied to a drawn site's
  // own `(b, i, j, k)` for the hover readout, which is what CASM's own answer
  // is asked for rather than matched back from `coordinate_cart`. Undefined or
  // the identity before anything has been applied.
  siteRep?: SiteCoordinateRepData;

  // U = P T, the unit cell the Supercell settings name, in Cartesian
  // coordinates, as rows. See the note on `placeOf` for P, U and S. Which
  // cells of it are outlined is not passed: it is asked of the atoms, below.
  unitCellVectors?: number[][];

  // Where the labeled primitive lattice vectors a, b, c are shown.
  latticeVectors?: PrimLatticeVectors;

  // Where the labeled unit cell lattice vectors a', b', c' are shown.
  unitLatticeVectors?: PrimLatticeVectors;

  // Where the camera is to stand -- what it looks at and how much it takes in
  // -- applied whenever this is a different object, as `viewAxes` is. Null or
  // undefined leaves the pan and the zoom alone, which is what aiming the axes
  // on their own does.
  viewStand?: CameraStand | null;

  // Axes to aim the view along, applied whenever this is a different object:
  // pass a new one to point the view again, even at axes it has had before.
  // Null leaves the view where the mouse last put it.
  //
  // Only b2 and b3 are read -- which way is up, and where the camera looks
  // from -- since b1 follows from those two.
  viewAxes?: ViewAxes | null;

  // Where the view publishes the axes it is currently looking along, for a
  // readout outside it. Pass one made by `makeCameraOrientationLink` and
  // follow it with `subscribeToCameraOrientation`.
  orientationLink?: CameraOrientationLink;

  // A symmetry operation to show the atoms moving under, from
  // `makeSiteMotion`. Passing a new object sets them off along it; the same
  // one again does nothing, so it can be held in state across other changes.
  //
  // The atoms hold where they land until new sites arrive, so the caller draws
  // the supercell the operation landed on when `onMotionEnd` says the atoms
  // have arrived, and the structure is redrawn under them once the server has
  // answered. Nothing else about the view moves: the cell stays outlined where
  // it was until then.
  motion?: SiteMotion | null;

  // Called once, when the atoms reach the end of `motion`.
  onMotionEnd?: () => void;

  // The line an operation turns the crystal about, from `operationAxis`, drawn
  // across the block. Null draws none.
  //
  // The caller says which operation's it is, since that is its choice to make;
  // the view only measures how far it reaches across what is on screen. It is
  // drawn wherever it really is, which for an axis at the edge of the cell is
  // alongside the block rather than through it.
  symmetryAxis?: SymmetryAxis | null;

  // The plane an operation reflects the crystal across, from `operationPlane`,
  // drawn as a translucent patch across the block. Null draws none.
  //
  // A mirror and a glide are the operations that have one, and they have no
  // line and no point -- so this and `symmetryAxis` are never both given for
  // the same operation.
  symmetryPlane?: SymmetryPlane | null;

  // The point an operation carries the crystal through, from `inversionPoint`,
  // drawn as an open circle. Null draws none.
  //
  // Independent of `symmetryAxis`: a rotoinversion has both, its point lying
  // on its line, while the inversion has only the point and a rotation only
  // the line.
  inversionPoint?: number[] | null;

  colorBy?: PrimColorBy;

  // Sites to highlight; null highlights every site.
  highlight?: PrimHighlight | null;

  // What to draw at each site, when the block is not the prim drawn as its
  // default occupants.
  //
  // These two go together and are the whole of what a configuration adds to
  // the drawing: `siteExpansion` says which spheres a site draws and which
  // entry of `drawTable` each takes its color and size from, and `drawTable`
  // is that table. Passing neither draws the prim, which is what the prim
  // viewer does; passing both draws whatever the caller can describe, and
  // nothing in this file has to know what that is.
  //
  // `drawTable` is plain values rather than the parsed colors the drawing
  // uses, so that building one needs no three.js: the view parses it once and
  // applies `selectedColorFactor` to the highlighted entries, exactly as it
  // does for the prim's own table.
  siteExpansion?: SiteExpansion | null;
  drawTable?: DrawEntry[] | null;

  // Who answers for a site's symmetry on the hover card.
  //
  // The third of the optional props, and the same seam as the two above: null
  // leaves the prim's own `site_name` and site point group in force, which is
  // what the prim viewer wants. Passing one says the prim's answer is about a
  // different crystal, and the card then prints this or -- for a site this
  // cannot answer for -- nothing at all. It never falls back, because the
  // fallback is exactly the wrong claim this replaces.
  siteSymmetry?: SiteSymmetryAt | null;

  // The legend's rows: one marker and one name per occupant that is drawn.
  //
  // Given rather than worked out here, for the same reason `drawTable` is:
  // what a site is drawn as is the caller's answer once a configuration is
  // being drawn, so which occupants appear is the caller's answer too. What
  // the view owns is where the legend goes, which is a property of the view's
  // own corners -- the gizmo and the dials already stand in one of them.
  //
  // Empty or null draws nothing. See `drawnOccupants.ts` for the two answers,
  // and `OccupantLegend.tsx` for the box.
  legend?: LegendEntry[] | null;

  // Whether anything is highlighted at all, when `drawTable` decides what is.
  //
  // With the prim's own table the answer is `highlight !== null`, and this is
  // not needed. A caller whose highlight is not a site attribute -- picking
  // out an occupant of a configuration -- has nothing to put in `highlight`,
  // so it says so here instead. Undefined leaves the prim's rule in force.
  highlighting?: boolean;

  projection?: PrimProjection;

  // Multiplies the site marker radius; 1 is the Bokeh view's size.
  markerScale?: number;

  // Radius of a site outside the highlight, relative to one inside it. Has no
  // effect when nothing is highlighted.
  unhighlightedScale?: number;

  // The outline color of a highlighted site, and the thickness of that
  // outline in Angstroms.
  //
  // An absolute width and not a fraction of the site: shrinking the markers is
  // how a crowded block is made readable, and an outline that shrank with them
  // gave way exactly when the highlight was needed most.
  highlightColor?: string;
  outlineWidth?: number;

  // How far a highlighted site's fill is shifted from its usual color:
  // negative darkens, positive lightens. The Bokeh view's "selected color
  // factor", with the same meaning and range.
  selectedColorFactor?: number;

  height?: number;

  // Space left on either side of the view, in pixels. That space is what the
  // page is scrolled by: a wheel over the view itself zooms the camera
  // instead, so without it there is nowhere to put the pointer to reach the
  // rest of the page.
  //
  // A fixed width rather than a fraction, so it stays the size of a pointer
  // target and the view takes everything else a wider window gives it.
  gutter?: number;
}

export function PrimStructureView({
  geometry,
  latticePoints = [[0, 0, 0]],
  siteLatticePoints = null,
  siteCellPoints = null,
  ghosts = null,
  superlatticeVectors,
  unitCellVectors,
  cellLines = "primitive",
  masterGrid = "none",
  backgroundGrid = "none",
  backgroundGridCell = "axes",
  backgroundGridChosen = BACKGROUND_GRID_CHOSEN_DEFAULT,
  backgroundGridVectors = "origin",
  gridReset = 0,
  viewReset = 0,
  onCounts,
  cellShift = NO_CELL_SHIFT,
  siteTransform,
  siteRep,
  latticeVectors = "origin",
  unitLatticeVectors = "none",
  colorBy = "default_occ",
  highlight = null,
  siteExpansion = null,
  drawTable = null,
  siteSymmetry = null,
  legend = null,
  highlighting: highlightingProp,
  projection = "single-point",
  markerScale = 1.0,
  unhighlightedScale = UNHIGHLIGHTED_SCALE_DEFAULT,
  highlightColor = HIGHLIGHT_COLOR,
  outlineWidth = OUTLINE_WIDTH,
  selectedColorFactor = SELECTED_COLOR_FACTOR,
  height = 460,
  gutter = GUTTER_DEFAULT,
  viewAxes = null,
  viewStand = null,
  orientationLink,
  motion = null,
  onMotionEnd,
  symmetryAxis = null,
  symmetryPlane = null,
  inversionPoint = null,
}: PrimStructureViewProps) {
  const chrome = usePrimChrome();
  const controlsRef = useRef<any>(null);
  const [hovered, setHovered] = useState<number | null>(null);

  // The hover card, and where the atom it belongs to last projected to. Refs
  // and not state: the card is placed by writing one transform onto a div, and
  // a re-render of the whole view for every pixel the pointer travels is not
  // worth a tooltip.
  const hoverCardRef = useRef<HTMLDivElement | null>(null);
  const hoverAnchorRef = useRef<[number, number, number, number]>([0, 0, 0, 0]);

  // Placed from two directions, because neither alone covers the first frame
  // the card is drawn on: `hoverCardPosition` runs every frame but cannot know
  // the size of a card that React has not committed yet, and the ref callback
  // knows the size but only fires when the card mounts or its content changes.
  // Whichever runs second is the one that gets it right, and both are cheap.
  const placeHoverCard = useCallback(() => {
    const card = hoverCardRef.current;
    if (card === null) {
      return;
    }
    const [x, y, viewWidth, viewHeight] = hoverAnchorRef.current;
    const [dx, dy] = hoverCardOffset(
      [x, y],
      [card.offsetWidth, card.offsetHeight],
      [viewWidth, viewHeight],
    );
    card.style.transform = `translate(${dx}px, ${dy}px)`;
  }, []);

  // What drei's `Html` asks each frame for the point to hang the card from.
  // The answer is its own default -- the object's world position projected
  // through the camera into canvas pixels -- and the placement rides along on
  // it, since this is the one call that is handed the size of the canvas the
  // card has to stay inside of.
  const hoverCardPosition = useCallback(
    (
      el: THREE.Object3D,
      camera: THREE.Camera,
      size: {width: number; height: number},
    ): [number, number] => {
      const point = HOVER_CARD_PROJECTED.setFromMatrixPosition(el.matrixWorld).project(camera);
      const x = (point.x * 0.5 + 0.5) * size.width;
      const y = (-point.y * 0.5 + 0.5) * size.height;
      hoverAnchorRef.current = [x, y, size.width, size.height];
      placeHoverCard();
      return [x, y];
    },
    [placeHoverCard],
  );

  // How the a, b, c dial, and anything watching from outside, is told which
  // way the camera is facing.
  const ownLink = useMemo(makeCameraOrientationLink, []);
  const link = orientationLink ?? ownLink;

  // Axes waiting to be applied, and what tells `FrameCamera` to apply them.
  // Held in a ref rather than passed down, because they may arrive before the
  // camera has been placed for the first time, and then have to wait.
  const requestedAxesRef = useRef<ViewAxes | null>(null);
  const requestedStandRef = useRef<CameraStand | null>(null);
  const [applyToken, setApplyToken] = useState(0);
  useEffect(() => {
    if (viewAxes === null) {
      return;
    }
    requestedAxesRef.current = viewAxes;
    setApplyToken((token) => token + 1);
  }, [viewAxes]);
  useEffect(() => {
    if (viewStand === null || viewStand === undefined) {
      return;
    }
    requestedStandRef.current = viewStand;
    setApplyToken((token) => token + 1);
  }, [viewStand]);

  // The view, as the camera last had it.
  //
  // Only read back when the camera object itself is replaced, which is a
  // change of projection: every other time `FrameCamera` reads the live
  // camera, which cannot fall behind. Recorded on every change and not only at
  // the end of an interaction, because the orientation gizmo moves the camera
  // without ever ending one.
  const viewRef = useRef<CameraView | null>(null);
  const rememberView = () => {
    const controls = controlsRef.current;
    if (!controls) {
      return;
    }
    // The canvas, whose height is what an orthographic zoom is relative to.
    const height = controls.domElement?.clientHeight ?? 0;
    if (height <= 0) {
      return;
    }
    viewRef.current = readView(
      controls.object as THREE.Camera,
      controls.target as THREE.Vector3,
      height,
    );
    // Whoever is watching from outside gets it too. This runs on every change
    // the controls report, and `FrameCamera` ends by updating them, so the
    // link is up to date after a drag and after a placement alike.
    link.target.copy(viewRef.current.target);
    link.viewHeight = viewRef.current.viewHeight;
  };

  // Before the early return below: hooks cannot be called conditionally.
  // Without a supercell to frame on, the prim's own cell is the supercell,
  // and it is its own unit cell.
  const cellVectors = superlatticeVectors ?? geometry?.lattice_vectors;
  const unitCell = unitCellVectors ?? geometry?.lattice_vectors ?? [];
  // The block the atoms are drawn from: the cells they set off in, which after
  // an operation is no longer the block the server describes. The primitive
  // cell outline is drawn from these as well -- see `CellEdges`.
  const siteCells = siteCellPoints ?? latticePoints;
  const drawn = useMemo(
    () =>
      geometry
        ? makeDrawnSites(
            geometry,
            siteCells,
            siteLatticePoints,
            siteTransform,
            ghosts,
            siteExpansion,
          )
        : [],
    [geometry, siteCells, siteLatticePoints, siteTransform, ghosts, siteExpansion],
  );

  // Whether anything is picked out. The caller's word for it when there is
  // one, and otherwise the prim's rule -- a highlight is a site attribute, and
  // there is one or there is not.
  const highlighting = highlightingProp ?? highlight !== null;

  // How much of the block is on screen, in sites and in images.
  //
  // Counted rather than sliced. The images are still appended after the sites,
  // but a site can draw more than one sphere -- a molecular occupant draws one
  // per atom -- so neither count is a fixed offset into the list any more, and
  // a site is counted once however many spheres it drew.
  const {sites: n_sites, images: n_ghosts} = useMemo(
    () => countDrawnSites(drawn),
    [drawn],
  );

  // Depends only on the prim, so the shades stay put as the view is changed.
  const occupantColors = useMemo(
    () => (geometry ? makeOccupantColors(geometry) : {}),
    [geometry],
  );
  // Color, size, and highlight state per entry of the draw table, so the
  // per-atom loops do no color parsing and no attribute matching however large
  // the block is.
  //
  // The table is indexed by `DrawnSite.drawIndex`. With nothing supplied that
  // is the sublattice and the table is the prim's basis drawn as its default
  // occupants; a caller drawing something that varies from cell to cell -- a
  // configuration -- supplies both the table and the expansion that indexes
  // it, and this file needs to know nothing about what varies.
  const siteDraw = useMemo(
    () =>
      drawTable !== undefined && drawTable !== null
        ? drawTable.map((entry) => ({
            isHighlighted: entry.isHighlighted,
            color: new THREE.Color(
              entry.isHighlighted
                ? adjustColor(entry.color, selectedColorFactor)
                : entry.color,
            ),
            radius: entry.radius,
          }))
        : geometry
          ? makeSiteDrawParams(
              geometry,
              occupantColors,
              colorBy,
              highlight,
              selectedColorFactor,
            )
          : [],
    [
      drawTable,
      geometry,
      occupantColors,
      colorBy,
      highlight,
      selectedColorFactor,
    ],
  );

  // How many of the drawn sites the highlight picks out.
  //
  // Over the sites alone, and not over the images beyond them: an image is the
  // same cell's atom seen again at a far face, so counting one would report
  // more highlighted things than there are sites to highlight. Null when
  // nothing is highlighted at all -- not the whole basis, which is the honest
  // answer to a question nobody asked -- and that is what leaves the chip off.
  //
  // Keyed on the attribute and the value rather than on `highlight` itself,
  // since the caller builds that object afresh on every render of its own and
  // this walks every atom on screen.
  // Read off the draw table rather than tested again here, so that a caller
  // highlighting by something the prim's site attributes do not describe -- a
  // configuration's occupants -- is counted by the same rule it is drawn by.
  // For the prim the two are the same test: the table is built by
  // `makeSiteDrawParams`, which is `siteAttributeMatches` per sublattice.
  const n_highlighted = useMemo(() => {
    if (!highlighting) {
      return null;
    }
    let count = 0;
    for (const item of drawn) {
      if (item.atomIndex !== 0 || item.isGhost) {
        continue;
      }
      if (siteDraw[item.drawIndex]?.isHighlighted) {
        count += 1;
      }
    }
    return count;
  }, [drawn, siteDraw, highlighting]);

  // Reported outward, for the chips in the bar above the drawing.
  //
  // Through a ref and keyed on the three numbers alone, so that nothing else
  // can set it off: a caller passing a fresh arrow on every render would
  // otherwise report on every render, and the counts would then be state the
  // camera moved. `drawn` changes only when the block, the placement, or the
  // carried operation does, so this fires when what is on screen actually
  // changes and at no other time.
  const reportCounts = useRef(onCounts);
  reportCounts.current = onCounts;
  useEffect(() => {
    reportCounts.current?.({
      sites: n_sites,
      images: n_ghosts,
      highlighted: n_highlighted,
    });
  }, [n_sites, n_ghosts, n_highlighted]);

  // Where the block has been moved to, in Cartesian coordinates: the shift is
  // in prim cells, and everything that is not a site is placed in Angstroms.
  const shift = useMemo(() => {
    const vectors = geometry?.lattice_vectors;
    if (!vectors) {
      return [0.0, 0.0, 0.0];
    }
    return [0, 1, 2].map(
      (d) => -[0, 1, 2].reduce((sum, i) => sum + cellShift[i] * vectors[i][d], 0),
    );
  }, [geometry, cellShift]);

  // The unit cells to outline: the ones the atoms are actually in.
  //
  // Asked of the atoms rather than worked out from `U->S`, and for the reason
  // `drawnCells` was written for. The cells whose own corner falls inside the
  // supercell are `det(U->S)` of them and the right volume, but they are not
  // the region the atoms fill unless `U->S` is diagonal: a sheared supercell
  // is a slanted parallelepiped, and the cells of a lattice never tile one.
  // The atoms settle it -- every atom is in the cell it is inside of, so no
  // atom is outside the cells drawn and no cell is drawn empty -- and for a
  // repeat count it gives back exactly the block it replaces.
  //
  // The sites alone, without the images that close the cells: an image is at
  // the far face of a cell it does not belong to, and counting one would draw
  // a shell of cells around the block holding nothing else.
  //
  // One point per site rather than one per sphere. A molecular occupant draws
  // an atom per species, and an atom of it can sit outside the cell its site
  // is in -- which would outline a cell holding no site at all. `atomIndex 0`
  // is the site's own coordinate, and that is what decides its cell.
  //
  // The shift is taken off first. It is added back by `CellEdges`, which
  // places every corner it draws, while an atom carries it already.
  // Before the prim has arrived there is no cell to be in, and this runs all
  // the same: hooks cannot wait for the early return below.
  const unitCells = useMemo(
    () =>
      unitCell.length === 3
        ? cellsHolding(
            unitCell,
            drawn
              .filter((site) => site.atomIndex === 0 && !site.isGhost)
              .map((site) => site.coordinate_cart.map((x, d) => x - shift[d])),
          )
        : [],
    [unitCell, drawn, shift],
  );

  // The motion in progress, which the two meshes of atoms share.
  //
  // A motion belongs to the atoms it set off with, so new sites end it: they
  // are the structure the operation landed on, drawn where the server says it
  // is, and the path that led there is over. Marked while rendering rather
  // than in an effect because a child's effects run before its parent's, and
  // the meshes would otherwise place the new atoms along the old path -- with
  // nothing left to draw a frame that corrects it.
  const motionRef = useRef<MotionRun | null>(null);
  const motionSitesRef = useRef<DrawnSite[] | null>(null);
  if (motionSitesRef.current !== drawn) {
    motionSitesRef.current = drawn;
    if (motionRef.current !== null) {
      motionRef.current.stale = true;
    }
  }

  // A tooltip is pinned to where its atom rests, so it would be left behind by
  // one that is moving.
  useEffect(() => {
    if (motion !== null) {
      setHovered(null);
    }
  }, [motion]);

  // Which sets of vectors are drawn at the origin, so that the cell edges know
  // which of their own the scene already covers.
  const drawnVectors = useMemo(() => {
    const sets: number[][][] = [];
    if (latticeVectors === "origin" && geometry) {
      sets.push(geometry.lattice_vectors);
    }
    if (unitLatticeVectors === "origin" && unitCell.length === 3) {
      sets.push(unitCell);
    }
    return sets;
  }, [latticeVectors, unitLatticeVectors, geometry, unitCell]);
  const view = useMemo(
    () =>
      cellVectors
        ? framing(cellVectors, shift)
        : {center: [0, 0, 0] as [number, number, number], radius: 1.0},
    [cellVectors, shift],
  );

  // The atoms as drawn, which is what a symmetry axis or plane is measured
  // against.
  const atomPoints = useMemo(
    () => drawn.map((item) => item.coordinate_cart),
    [drawn],
  );

  // Where the atom that started at the first basis site is now: the site a
  // glide's arrow is hung on -- see `glideArrow`.
  //
  // Carried by `siteTransform`, which is exactly what carries the atoms, so
  // the anchor is the drawn position of a real atom and not a point near one.
  // It follows from that that it moves when they do: apply the glide and the
  // atom lands where the arrow's head was, so the arrow steps along by one
  // glide translation and draws the next step of the same row. `siteTransform`
  // is settled when the atoms land, alongside the cell lines, so the arrow
  // stands still while they travel and moves once with them.
  const glideAnchor = useMemo(() => {
    const start = geometry?.sites[0]?.coordinate_cart;
    if (!start) {
      return null;
    }
    const M = siteTransform?.matrix;
    const t = siteTransform?.translation;
    if (!M || !t) {
      return start;
    }
    return [0, 1, 2].map(
      (d) =>
        M[d][0] * start[0] + M[d][1] * start[1] + M[d][2] * start[2] + t[d],
    );
  }, [geometry, siteTransform]);

  // The primitive cell as it is drawn now: turned by whatever has been applied.
  //
  // For drawing, and for nothing else. The hover readout names cells in the
  // prim as CASM has it and never in these -- see the note on `placeOf`.
  //
  // An operation carries the crystal bodily, and the cell goes with it. The
  // image of a primitive cell under an operation of the prim's symmetry is
  // another primitive cell of the same lattice -- the rotation carries lattice
  // vectors onto lattice vectors -- so the outline still ends on lattice points
  // and still holds exactly the atoms it held before. It is the same choice the
  // other cell lines make already, since the supercell an operation lands on is
  // the turned supercell.
  const primOutlineVectors = useMemo(() => {
    const vectors = geometry?.lattice_vectors;
    if (!vectors) {
      return [];
    }
    const M = siteTransform?.matrix;
    if (!M) {
      return vectors;
    }
    return vectors.map((v) =>
      [0, 1, 2].map((d) => M[d][0] * v[0] + M[d][1] * v[1] + M[d][2] * v[2]),
    );
  }, [geometry, siteTransform]);

  // The three vectors of whichever lattice a grid is drawn from, in the
  // orientation the cells had before anything was applied: the current ones
  // turned back by what has been applied, since the drawn cell is the turned
  // one and the grid is the frame it turned in.
  const gridVectorsOf = useCallback(
    (kind: PrimMasterGrid) => {
      if (kind === "none" || !geometry) {
        return [];
      }
      const M = siteTransform?.matrix;
      // The transpose is the inverse: the Cartesian matrix of a crystal
      // symmetry operation is orthogonal.
      const unturn = (v: number[]) =>
        M
          ? [0, 1, 2].map((d) => M[0][d] * v[0] + M[1][d] * v[1] + M[2][d] * v[2])
          : v;
      if (kind === "primitive") {
        return geometry.lattice_vectors;
      }
      const vectors = kind === "unit" ? unitCell : cellVectors;
      return (vectors ?? geometry.lattice_vectors).map(unturn);
    },
    [geometry, unitCell, cellVectors, siteTransform],
  );

  const masterGridVectors = useMemo(
    () => gridVectorsOf(masterGrid),
    [gridVectorsOf, masterGrid],
  );

  const backgroundLatticeVectors = useMemo(
    () => gridVectorsOf(backgroundGrid),
    [gridVectorsOf, backgroundGrid],
  );

  // The two vectors typed for a chosen cell, in the indices the grid is worked
  // out in -- which is what they are typed in: the lattice the "Lattice"
  // setting names, the same one its lines and their labels belong to. A grid
  // of unit cells is asked for a cell of unit cells, rather than for whichever
  // primitive vectors happen to add up to one.
  const chosenGridVectors = useMemo(() => {
    if (backgroundGridCell !== "chosen" || !geometry) {
      return null;
    }
    return backgroundGridChosen.map(
      (v) => [v[0], v[1], v[2]] as Indices,
    ) as [Indices, Indices];
  }, [backgroundGridCell, backgroundGridChosen, geometry]);

  // The Cartesian box the cell lines have covered since the grid was last
  // started over, grown as the drawing moves. The block itself is a
  // parallelepiped and the grid is a lattice, so what passes between them is
  // the box around the block's eight corners.
  const gridKey = `${viewReset}:${gridReset}`;
  const [gridBounds, setGridBounds] = useState<{
    key: string;
    min: number[];
    max: number[];
  } | null>(null);

  useEffect(() => {
    if ((masterGrid === "none" && backgroundGrid === "none") || !cellVectors) {
      return;
    }
    const [A, B, C] = cellVectors;
    const corners: number[][] = [];
    for (const i of [0, 1]) {
      for (const j of [0, 1]) {
        for (const k of [0, 1]) {
          corners.push(
            [0, 1, 2].map(
              (d) => shift[d] + i * A[d] + j * B[d] + k * C[d],
            ),
          );
        }
      }
    }

    setGridBounds((previous) => {
      const started = previous === null || previous.key !== gridKey;
      const min = [0, 1, 2].map((d) =>
        Math.min(...corners.map((x) => x[d]), started ? Infinity : previous!.min[d]),
      );
      const max = [0, 1, 2].map((d) =>
        Math.max(...corners.map((x) => x[d]), started ? -Infinity : previous!.max[d]),
      );
      if (
        !started &&
        min.every((x, d) => x === previous!.min[d]) &&
        max.every((x, d) => x === previous!.max[d])
      ) {
        return previous;
      }
      return {key: gridKey, min, max};
    });
  }, [masterGrid, backgroundGrid, cellVectors, shift, gridKey]);

  // The background grid, and the view axis it was worked out for.
  //
  // Held rather than derived, because it is a picture of one direction of view
  // and not of the structure: it is worked out when the view axes are set or
  // when a different lattice is asked for, and it is taken down again -- not
  // worked out afresh -- when the view is turned away from what it was drawn
  // for. Orbiting the view is how a grid ends, and setting or snapping the
  // axes is how another one starts.
  const [background, setBackground] = useState<{
    // Null when there is none to draw, with `error` saying why.
    grid: BackgroundGrid | null;
    axis: number[];
    error: string | null;
  } | null>(null);

  // The axes as they were last handed to the view, so that a run of the effect
  // below can tell axes that have just arrived -- and that the camera has not
  // moved to yet -- from a run for some other reason, where the camera is
  // already where the grid should be worked out from.
  const appliedAxesRef = useRef<ViewAxes | null>(null);

  useEffect(() => {
    const arrived = viewAxes !== appliedAxesRef.current;
    appliedAxesRef.current = viewAxes;

    if (backgroundGrid === "none" || backgroundLatticeVectors.length !== 3) {
      setBackground(null);
      return;
    }
    if (projection !== "orthographic") {
      // A plane behind the structure is only in step with it under a parallel
      // projection: with a vanishing point it would be drawn smaller than the
      // structure it is a background for, and its lines would no longer pass
      // through where the lattice points are.
      setBackground({
        grid: null,
        axis: [0, 0, 1],
        error: "orthographic projection only",
      });
      return;
    }

    const axes =
      arrived && viewAxes !== null
        ? viewAxes
        : viewAxesFromCamera(link.quaternion);
    const axis = axes.b3;
    const {grid, error} = makeBackgroundGrid(
      backgroundLatticeVectors,
      axes,
      backgroundGridCell,
      chosenGridVectors,
    );

    // The same grid again is the same object again: this runs on every change
    // to the lattice it is drawn from, and an operation applied to the crystal
    // is such a change without being a change to the grid -- the lattice comes
    // back to itself. Holding what is already held keeps the drawn lines from
    // being rebuilt, and keeps the watch below from being started over.
    setBackground((previous) => {
      const next = {grid, axis, error};
      return previous !== null &&
        JSON.stringify(previous) === JSON.stringify(next)
        ? previous
        : next;
    });
  }, [
    backgroundGrid,
    backgroundLatticeVectors,
    backgroundGridCell,
    chosenGridVectors,
    viewAxes,
    projection,
    link,
  ]);

  // Take the grid down once the view has been turned off the row it was drawn
  // for.
  //
  // Only after the camera has been seen on that row: axes that have just been
  // set are applied a frame later than they arrive, and until then the camera
  // is still wherever it was before, which is not a reason to take down a grid
  // that was worked out for where it is going.
  const heldRef = useRef(false);
  useEffect(() => {
    heldRef.current = false;
    if (background === null || background.grid === null) {
      return;
    }
    const hold = Math.cos((BACKGROUND_GRID_HOLD * Math.PI) / 180.0);
    return subscribeToCameraOrientation(link, (quaternion) => {
      const b3 = viewAxesFromCamera(quaternion).b3;
      const along =
        b3[0] * background.axis[0] +
        b3[1] * background.axis[1] +
        b3[2] * background.axis[2];
      if (along > hold) {
        heldRef.current = true;
      } else if (heldRef.current) {
        setBackground({
          grid: null,
          axis: background.axis,
          error: "the view has been turned off the row",
        });
      }
    });
  }, [background, link]);

  // The largest site on screen, for the marks that have to clear one: the
  // outline is counted in, since a highlighted site wears one and it is the
  // outside of what is drawn that a mark has to stay clear of.
  const largestSite = useMemo(
    () =>
      siteDraw.reduce((most, params) => Math.max(most, params.radius), 0.0) *
        markerScale +
      outlineWidth,
    [siteDraw, markerScale, outlineWidth],
  );

  // Hovering is dropped for a large block; see `HOVER_LIMIT`.
  const hoverEnabled = drawn.length <= HOVER_LIMIT;
  useEffect(() => {
    if (!hoverEnabled) {
      setHovered(null);
    }
  }, [hoverEnabled]);

  if (!geometry) {
    return (
      <Box
        sx={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Typography variant="body2" color="text.secondary">
          No prim.
        </Typography>
      </Box>
    );
  }

  // The view is laid out with margins rather than a width: a block fills what
  // is left of the page, so a wider window makes the view wider rather than
  // the gutters.
  // -- Where a turn pivots --
  //
  // The point the camera looks at, which is both what a turn of the view goes
  // about and what sits at the middle of the drawing -- see `RotationControl`
  // for the turns themselves. Moving it is a pan and nothing else: the aim
  // and the zoom are kept, so what changes is which point holds still.
  //
  // Written straight into the ref `FrameCamera` reads, rather than reported
  // out and handed back as `viewStand`: the camera is this component's, and a
  // round trip through the page would only put the same numbers back. The
  // page still sees it, since `rememberView` publishes the target on the link
  // and the settings text is written from there.
  const setPivot = (target: number[]) => {
    requestedStandRef.current = {
      target: [...target],
      height: viewRef.current?.viewHeight ?? link.viewHeight,
    };
    setApplyToken((token) => token + 1);
  };

  const pickPivot = (index: number) => {
    const site = drawn[index];
    if (site) {
      setPivot(site.coordinate_cart);
    }
  };

  const hoveredSite = hovered === null ? null : drawn[hovered];

  // Not a hook: everything from here down is past the early return above, and
  // a hook here would be one more on the renders that have a prim than on the
  // renders that do not. It is a 3x3 inverse for one atom, so there is nothing
  // to memoize for anyway.
  const hoveredPlace =
    hoveredSite === null
      ? null
      : placeOf(
          hoveredSite.coordinate_cart,
          geometry.lattice_vectors,
          unitCell,
          cellVectors ?? geometry.lattice_vectors,
        );
  // The site the pointer is over now, and which primitive cell it is in --
  // CASM's integral site coordinate `(b, i, j, k)`, read off exactly by
  // applying the run of operations' `siteRep` to the site the atom was drawn
  // from. Not the same as `hoveredSite.site`, which is frozen at that
  // placement: an applied operation can carry a site onto a different
  // sublattice of `P`, and this follows it there.
  const hoveredCurrentSite = (() => {
    if (hoveredSite === null) {
      return null;
    }
    const {sublattice, cell} = applySiteRep(
      siteRep ?? identitySiteRep(geometry.sites.length),
      hoveredSite.site.sublattice,
      hoveredSite.cell,
    );
    return {site: geometry.sites[sublattice], cell};
  })();

  // What the card says about that site's symmetry.
  //
  // The prim's own answer only while nothing has taken it over. A caller that
  // has -- because what is drawn is not the prim, and the prim's asymmetric
  // units and site groups belong to a different crystal -- answers here
  // instead, and a site it cannot answer for gets no symmetry line at all.
  // There is no falling back to the prim: that is the claim being replaced.
  const hoveredSymmetry: SiteSymmetryLabels | null =
    hoveredCurrentSite === null
      ? null
      : siteSymmetry === null
        ? {
            site_name: hoveredCurrentSite.site.site_name,
            pointgroup_international:
              hoveredCurrentSite.site.pointgroup_international,
            pointgroup_schoenflies:
              hoveredCurrentSite.site.pointgroup_schoenflies,
          }
        : siteSymmetry(
            hoveredCurrentSite.site.sublattice,
            hoveredCurrentSite.cell,
          );

  return (
    <div style={{marginLeft: gutter, marginRight: gutter}}>
      {/* What is drawn used to be counted here, in a line of prose above the
          canvas. It is now `onCounts`, and the chips in the bar above the view
          carry it -- see the decision of 2026-08-21 in the design notes. */}
      {/* Positioned, so the a, b, c dial can be laid over the canvas.
          Rounded and given a ground of its own, so the drawing sits on
          something with an edge rather than in the middle of the page.
          `overflow: hidden` is what makes the radius count: the canvas is a
          square element and would otherwise paint over the corners. */}
      <div
        style={{
          position: "relative",
          height,
          width: "100%",
          background: chrome.viewGround,
          border: `1px solid ${chrome.viewBorder}`,
          borderRadius: VIEW_RADIUS,
          overflow: "hidden",
          // A crosshair over an atom, and not a hand: the hand says a single
          // press does something, and here one does not. Only where hovering
          // is on -- above `HOVER_LIMIT` nothing knows what is under the
          // pointer until it is double-clicked, and the line below the
          // drawing is what says so.
          cursor: hovered !== null ? "crosshair" : "default",
        }}
      >
        {/* Drawn only when something changes: a prim sits still most of the
            time, and redrawing a large block sixty times a second to show the
            same picture is the view's largest cost when nothing is happening.
            Every mutation this file makes to a three.js object -- the instance
            matrices, the camera -- has to call `invalidate()` to be seen. */}
        <Canvas
          dpr={[1, 2]}
          frameloop="demand"
          // Double-clicking past every atom puts the pivot back where the
          // view starts it: the middle of the block of cells. r3f reaches a
          // miss only when the pointer has hardly moved, so a drag that ends
          // over empty space does not land here.
          onPointerMissed={(event) => {
            if (event.type === "dblclick") {
              setPivot(view.center);
            }
          }}
        >
          {projection === "orthographic" ? (
            <OrthographicCamera makeDefault={true} position={[0, -1, 0]}/>
          ) : (
            <PerspectiveCamera makeDefault={true} fov={45} position={[0, -1, 0]}/>
          )}

          {/* Keyed off the camera, which looks along +x_2 with +x_3 up. */}
          <ambientLight intensity={0.75}/>
          <directionalLight position={[0.6, -1.0, 0.8]} intensity={1.6}/>
          <directionalLight position={[-0.5, 0.8, -0.4]} intensity={0.5}/>

          {masterGrid !== "none" && (
            <MasterGrid vectors={masterGridVectors} bounds={gridBounds}/>
          )}

          {background?.grid && (
            <BackgroundGridLines
              shadows={background.grid.shadows}
              axis={background.axis}
              bounds={gridBounds}
            />
          )}
          {background?.grid && backgroundGridVectors === "origin" && (
            <BackgroundGridKey
              shadows={background.grid.shadows}
              axis={background.axis}
              bounds={gridBounds}
              labels={backgroundGridSaid(background.grid, backgroundGrid).vectors}
            />
          )}

          <CellEdges
            primVectors={primOutlineVectors}
            primCells={siteCells}
            unitCellVectors={unitCell}
            unitCells={unitCells}
            superlatticeVectors={cellVectors ?? geometry.lattice_vectors}
            cellLines={cellLines}
            drawnVectors={drawnVectors}
            shift={shift}
          />
          {latticeVectors === "origin" && (
            <LatticeVectors
              vectors={geometry.lattice_vectors}
              labels={PRIMITIVE_LABELS}
            />
          )}
          {unitLatticeVectors === "origin" && (
            <LatticeVectors vectors={unitCell} labels={UNIT_CELL_LABELS}/>
          )}
          {symmetryAxis !== null && cellVectors && geometry && (
            <SymmetryAxisLine
              axis={symmetryAxis}
              atoms={atomPoints}
              cellVectors={cellVectors}
              primVectors={geometry.lattice_vectors}
              largestSite={largestSite}
              shift={shift}
            />
          )}
          {symmetryPlane !== null && cellVectors && geometry && (
            <SymmetryPlanePatch
              plane={symmetryPlane}
              atoms={atomPoints}
              cellVectors={cellVectors}
              primVectors={geometry.lattice_vectors}
              glideAnchor={glideAnchor}
              largestSite={largestSite}
              shift={shift}
            />
          )}
          {inversionPoint !== null && geometry && (
            <InversionPointMark
              point={inversionPoint}
              primVectors={geometry.lattice_vectors}
              largestSite={largestSite}
            />
          )}
          {/* Always: the dial is not the only thing that may be following the
              camera, and a quaternion compared once a frame is not a cost. */}
          <ReportCameraOrientation link={link}/>
          {/* Before the meshes, so that a motion is started and its frames are
              asked for before anything places atoms along it. */}
          <SiteMotionDriver
            motion={motion}
            motionRef={motionRef}
            onMotionEnd={onMotionEnd}
          />
          <Sites
            siteDraw={siteDraw}
            drawn={drawn}
            highlighting={highlighting}
            markerScale={markerScale}
            unhighlightedScale={unhighlightedScale}
            motionRef={motionRef}
            hoverEnabled={hoverEnabled}
            onHover={setHovered}
            onPick={pickPivot}
          />
          <HighlightOutlines
            siteDraw={siteDraw}
            drawn={drawn}
            markerScale={markerScale}
            highlightColor={highlightColor}
            outlineWidth={outlineWidth}
            motionRef={motionRef}
          />

          {hoveredSite && hoveredCurrentSite && (
            <Html
              position={[
                hoveredSite.coordinate_cart[0],
                hoveredSite.coordinate_cart[1],
                hoveredSite.coordinate_cart[2],
              ]}
              style={{pointerEvents: "none"}}
              calculatePosition={hoverCardPosition}
            >
              <div
                ref={(node) => {
                  hoverCardRef.current = node;
                  placeHoverCard();
                }}
                style={{
                  // Beside the atom until `placeHoverCard` has measured it,
                  // which is the same place it lands whenever there is room.
                  transform: `translate(${HOVER_CARD_GAP}px, -50%)`,
                  background: chrome.tipGround,
                  border: `1px solid ${chrome.tipBorder}`,
                  color: chrome.tipText,
                  borderRadius: 3,
                  padding: "2px 6px",
                  fontSize: 12,
                  whiteSpace: "nowrap",
                  lineHeight: 1.4,
                }}
              >
                <div>
                  {`b=${hoveredCurrentSite.site.sublattice}`}
                  {hoveredSymmetry !== null && `, ${hoveredSymmetry.site_name}`}
                  {`, (i, j, k)=(${hoveredCurrentSite.cell.join(", ")})`}
                </div>
                <div>
                  {`occupants: ${hoveredCurrentSite.site.occ_dof.join(", ")}`}
                  {hoveredCurrentSite.site.local_dof.length > 0 &&
                    `; DoF: ${hoveredCurrentSite.site.local_dof.join(", ")}`}
                </div>
                {/* Left off entirely when nothing can answer for it, rather
                    than written with a dash: a line saying "site symmetry: --"
                    reads as an answer, and this is the absence of one. */}
                {hoveredSymmetry !== null && (
                  <div>
                    {`site symmetry: ${hoveredSymmetry.pointgroup_international}`}
                    {` (${hoveredSymmetry.pointgroup_schoenflies})`}
                  </div>
                )}
                <div>{`x_cart = ${formatCoordinate(hoveredSite.coordinate_cart)}`}</div>
                {/* Every cell on screen, in a fixed order, so the reading that
                    answers the question at hand is always in the same place. */}
                {hoveredPlace?.prim && (
                  <div>
                    {`x_frac (prim cell) = ${formatCoordinate(hoveredPlace.prim)}`}
                  </div>
                )}
                {hoveredPlace?.unit && (
                  <div>
                    {`x_frac (unit cell) = ${formatCoordinate(hoveredPlace.unit)}`}
                  </div>
                )}
                {hoveredPlace?.supercell && (
                  <div>
                    {`x_frac (supercell) = ${formatCoordinate(hoveredPlace.supercell)}`}
                  </div>
                )}
              </div>
            </Html>
          )}

          <OrbitControls
            ref={controlsRef}
            enablePan={true}
            enableDamping={true}
            onChange={rememberView}
            onEnd={rememberView}
          />
          <FrameCamera
            center={view.center}
            radius={view.radius}
            // What the view is started over for: a different prim, or the
            // Reset view button. Not the number of cells, and not the
            // projection.
            fitKey={`${geometry.proj_id}|${viewReset}`}
            applyToken={applyToken}
            axesRef={requestedAxesRef}
            standRef={requestedStandRef}
            controlsRef={controlsRef}
            viewRef={viewRef}
          />
          <GizmoHelper
            alignment="bottom-right"
            margin={[GIZMO_MARGIN, GIZMO_MARGIN]}
          >
            <GizmoViewport labelColor="white" axisHeadScale={1}/>
          </GizmoHelper>
        </Canvas>
        {/* The dials asked for, standing in a row leftward from the gizmo.
            Built as a list so that each knows how many are ahead of it. */}
        {[
          latticeVectors === "cartesian"
            ? {
                key: "prim",
                vectors: geometry.lattice_vectors,
                labels: PRIMITIVE_LABELS,
                colors: undefined,
              }
            : null,
          unitLatticeVectors === "cartesian"
            ? {
                key: "unit",
                vectors: unitCell,
                labels: UNIT_CELL_LABELS,
                colors: undefined,
              }
            : null,
          backgroundGridVectors === "cartesian" && background?.grid
            ? {
                key: "background",
                vectors: background.grid.shadows,
                labels: BACKGROUND_GRID_LABELS_SHORT,
                colors: [MASTER_GRID_COLOR, MASTER_GRID_COLOR],
              }
            : null,
        ]
          .filter((dial) => dial !== null)
          .map((dial, slot) => (
            <LatticeAxesDial
              key={dial.key}
              vectors={dial.vectors}
              labels={dial.labels}
              colors={dial.colors}
              slot={slot}
              link={link}
            />
          ))}
        {/* In the opposite corner from the dials, and inside the same box, so
            that a marker and the atoms it names are read without leaving the
            drawing. */}
        <OccupantLegend occupants={legend ?? []}/>
      </div>
      {/* How the view is worked, and nothing else: "Reset view" used to stand
          here and is now a cap in the bar above the drawing, where it sits
          with the other presses that act on the whole view. What reaches it
          from there is `viewReset`. */}
      <Box
        sx={{display: "flex", alignItems: "center", gap: 1.5, marginTop: 1}}
      >
        <Typography variant="caption" color="text.secondary">
          {hoverEnabled
            ? "drag to rotate, scroll to zoom, hover a site for its data, " +
              "double-click to set the rotation pivot"
            : "drag to rotate, scroll to zoom, double-click to set the " +
              `rotation pivot, no hover above ${HOVER_LIMIT.toLocaleString()} sites`}
        </Typography>
      </Box>
      {/* What the grid behind the structure is made of, or why there is none.
          Only when one has been asked for: with the setting off there is
          nothing to report. */}
      {backgroundGrid !== "none" && background !== null && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{display: "block", marginTop: 0.5}}
        >
          {backgroundGridMessage(
            background.grid,
            background.error,
            backgroundGridCell,
            backgroundGrid,
          )}
        </Typography>
      )}
    </div>
  );
}

export default PrimStructureView;
