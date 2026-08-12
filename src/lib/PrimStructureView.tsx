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

import {useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";

import {Canvas, ThreeEvent, useThree} from "@react-three/fiber";
import {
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
  DrawnSite,
  PrimGeometryData,
  PrimSiteAttribute,
  PrimSiteInfo,
  adjustColor,
  formatCoordinate,
  makeDrawnSites,
  makeOccupantColors,
  siteAttributeMatches,
  siteRadius,
  siteSpeciesColor,
} from "./primGeometry";

// Unit cell edges, and the three lattice vectors of the cell at the origin.
// The lattice vector colors are the axis colors of the orientation gizmo, so
// a, b, c read the same way x_1, x_2, x_3 do there.
export const CELL_COLOR = "#888888";
export const LATTICE_VECTOR_COLORS = ["#d62728", "#2ca02c", "#1f77b4"];

// How a highlighted site is drawn, following the Bokeh prim view: the fill is
// darkened and the marker gets a thick outline in the highlight color, at
// unchanged size. Sites outside the highlight are left alone.
//
// `HIGHLIGHT_COLOR` and `SELECTED_COLOR_FACTOR` are that view's own defaults --
// the color its picker starts on, and the factor its styles tab applies through
// `adjust_color`.
export const HIGHLIGHT_COLOR = "cyan";
export const SELECTED_COLOR_FACTOR = -0.3;

// Outline thickness, as a fraction of a site's radius.
//
// The outline is a shell around the site, so unlike the Bokeh view's
// `line_width` this is a width in the scene rather than in pixels: it grows
// with the site as the view is zoomed, instead of staying a fixed number of
// pixels.
export const OUTLINE_FRACTION = 0.12;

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

// Range offered for `markerScale`. At 1 a site is drawn at half its species'
// nominal atomic radius, as in the Bokeh view; the low end thins out a dense
// basis, and the high end gives touching spheres.
export const MARKER_SCALE_MIN = 0.25;
export const MARKER_SCALE_MAX = 3.0;

// Range offered for `unhighlightedScale`, the size of a site outside the
// highlight relative to one inside it. Capped at 1, so a highlighted site is
// never the smaller of the two.
//
// The default leaves them at full size, as the Bokeh view does. It is offered
// at all because this view has depth: shrinking the rest is what lets a
// highlighted site be seen inside a block of several cells.
export const UNHIGHLIGHTED_SCALE_MIN = 0.1;
export const UNHIGHLIGHTED_SCALE_MAX = 1.0;
export const UNHIGHLIGHTED_SCALE_DEFAULT = 1.0;

// Fraction of the view the drawn cells are framed to fill.
const FRAMING_MARGIN = 1.3;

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

// How the scene is projected: "single-point" has one vanishing point, so a
// cell shrinks with distance; "orthographic" has none, so parallel cell edges
// stay parallel and equal lengths stay equal, at the cost of the depth cue
// that perspective gives.
export type PrimProjection = "single-point" | "orthographic";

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

// The edges of every unit cell drawn.
//
// The three edges at the origin of the first cell are drawn separately, as the
// lattice vectors, so they are left out here.
function CellEdges({
  geometry,
  repeats,
}: {
  geometry: PrimGeometryData;
  repeats: [number, number, number];
}) {
  const points = useMemo(() => {
    const [a, b, c] = geometry.lattice_vectors;
    const corner = (i: number, j: number, k: number): [number, number, number] => [
      i * a[0] + j * b[0] + k * c[0],
      i * a[1] + j * b[1] + k * c[1],
      i * a[2] + j * b[2] + k * c[2],
    ];

    // One edge per (corner, direction) pair, rather than 12 per cell: cells
    // that share a face would otherwise draw its edges twice each, and a
    // translucent line drawn twice is darker than one drawn once.
    const pts: [number, number, number][] = [];
    for (let i = 0; i <= repeats[0]; i++) {
      for (let j = 0; j <= repeats[1]; j++) {
        for (let k = 0; k <= repeats[2]; k++) {
          for (const [di, dj, dk] of [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ]) {
            if (
              i + di > repeats[0] ||
              j + dj > repeats[1] ||
              k + dk > repeats[2]
            ) {
              continue;
            }
            // The three edges leaving the origin are the lattice vectors,
            // which are drawn on their own.
            if (i === 0 && j === 0 && k === 0) {
              continue;
            }
            pts.push(corner(i, j, k), corner(i + di, j + dj, k + dk));
          }
        }
      }
    }
    return pts;
  }, [geometry, repeats[0], repeats[1], repeats[2]]);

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

// The lattice vectors a, b, c of the cell at the origin, labeled.
function LatticeVectors({geometry}: { geometry: PrimGeometryData }) {
  const vectors = geometry.lattice_vectors;
  const labels = ["a", "b", "c"];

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
  hoverEnabled,
  onHover,
}: {
  siteDraw: SiteDrawParams[];
  drawn: DrawnSite[];
  // Whether anything is highlighted at all. With nothing highlighted, no site
  // is set aside: everything keeps its own color and size, rather than every
  // site being drawn as if selected.
  highlighting: boolean;
  markerScale: number;
  unhighlightedScale: number;
  hoverEnabled: boolean;
  onHover: (index: number | null) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }
    const matrix = new THREE.Matrix4();

    // `sublattice` is the site's index in the prim basis, so it indexes the
    // per-site parameters directly.
    for (let i = 0; i < drawn.length; i++) {
      const item = drawn[i];
      const params = siteDraw[item.site.sublattice];
      const isSetAside = highlighting && !params.isHighlighted;

      const radius =
        params.radius * markerScale * (isSetAside ? unhighlightedScale : 1.0);
      matrix.makeScale(radius, radius, radius);
      matrix.setPosition(
        item.coordinate_cart[0],
        item.coordinate_cart[1],
        item.coordinate_cart[2],
      );
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, params.color);
    }

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();

    // The scene is only drawn on demand, and this wrote to the mesh behind
    // react-three-fiber's back: without this, a change with no visible cause
    // of its own -- a size slider, a different coloring -- would not appear
    // until something else happened to draw a frame.
    invalidate();
  }, [siteDraw, drawn, highlighting, markerScale, unhighlightedScale, invalidate]);

  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(event.instanceId === undefined ? null : event.instanceId);
  };

  return (
    <instancedMesh
      ref={meshRef}
      // `args` sizes the buffers, so remount when the count changes.
      key={drawn.length}
      args={[undefined, undefined, drawn.length]}
      onPointerMove={hoverEnabled ? handleMove : undefined}
      onPointerOut={hoverEnabled ? () => onHover(null) : undefined}
      // Without a handler r3f would not raycast this mesh anyway; this also
      // keeps it out of any other hit test.
      raycast={hoverEnabled ? undefined : () => null}
    >
      <sphereGeometry args={sphereArgs(drawn.length)}/>
      <meshStandardMaterial roughness={0.45} metalness={0.0}/>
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
  outlineFraction,
}: {
  siteDraw: SiteDrawParams[];
  drawn: DrawnSite[];
  markerScale: number;
  highlightColor: string;
  outlineFraction: number;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const invalidate = useThree((state) => state.invalidate);

  const outlined = useMemo(
    () => drawn.filter((item) => siteDraw[item.site.sublattice].isHighlighted),
    [drawn, siteDraw],
  );

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }
    const matrix = new THREE.Matrix4();

    for (let i = 0; i < outlined.length; i++) {
      const item = outlined[i];
      const radius =
        siteDraw[item.site.sublattice].radius *
        markerScale *
        (1.0 + outlineFraction);
      matrix.makeScale(radius, radius, radius);
      matrix.setPosition(
        item.coordinate_cart[0],
        item.coordinate_cart[1],
        item.coordinate_cart[2],
      );
      mesh.setMatrixAt(i, matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    invalidate();
  }, [siteDraw, outlined, markerScale, outlineFraction, invalidate]);

  if (outlined.length === 0) {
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
  geometry: PrimGeometryData,
  repeats: [number, number, number],
): { center: [number, number, number]; radius: number } {
  const [a, b, c] = geometry.lattice_vectors;
  const center: [number, number, number] = [0, 0, 0];
  for (let d = 0; d < 3; d++) {
    center[d] = 0.5 * (repeats[0] * a[d] + repeats[1] * b[d] + repeats[2] * c[d]);
  }

  let r2 = 0.0;
  for (const i of [0, repeats[0]]) {
    for (const j of [0, repeats[1]]) {
      for (const k of [0, repeats[2]]) {
        let d2 = 0.0;
        for (let d = 0; d < 3; d++) {
          const x = i * a[d] + j * b[d] + k * c[d] - center[d];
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
// A layout effect, not an effect: a new camera from a projection switch starts
// at its own default position, and this has to move it before anything is drawn
// with it.
function FrameCamera({
  center,
  radius,
  fitKey,
  controlsRef,
  viewRef,
}: {
  center: [number, number, number];
  radius: number;
  fitKey: string;
  controlsRef: React.MutableRefObject<any>;
  viewRef: React.MutableRefObject<CameraView | null>;
}) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const fittedRef = useRef<string | null>(null);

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
    const view = needsFit
      ? fitView(
          center,
          radius,
          size,
          new THREE.Vector3(...INITIAL_VIEW_DIRECTION),
          new THREE.Vector3(...INITIAL_UP),
        )
      : viewRef.current!;
    fittedRef.current = fitKey;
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
    camera.near = Math.max(distance * 0.01, 1e-4);
    camera.far = (distance + 2.0 * radius) * 4.0;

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

  // Unit cells to draw along a, b, and c.
  repeats?: [number, number, number];

  colorBy?: PrimColorBy;

  // Sites to highlight; null highlights every site.
  highlight?: PrimHighlight | null;

  projection?: PrimProjection;

  // Multiplies the site marker radius; 1 is the Bokeh view's size.
  markerScale?: number;

  // Radius of a site outside the highlight, relative to one inside it. Has no
  // effect when nothing is highlighted.
  unhighlightedScale?: number;

  // The outline color of a highlighted site, and the thickness of that
  // outline as a fraction of the site's radius.
  highlightColor?: string;
  outlineFraction?: number;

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
  repeats = [1, 1, 1],
  colorBy = "default_occ",
  highlight = null,
  projection = "single-point",
  markerScale = 1.0,
  unhighlightedScale = UNHIGHLIGHTED_SCALE_DEFAULT,
  highlightColor = HIGHLIGHT_COLOR,
  outlineFraction = OUTLINE_FRACTION,
  selectedColorFactor = SELECTED_COLOR_FACTOR,
  height = 460,
  gutter = GUTTER_DEFAULT,
}: PrimStructureViewProps) {
  const controlsRef = useRef<any>(null);
  const [resetToken, setResetToken] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  // The view, as the user last left it. Recorded at the end of an interaction
  // rather than continuously, so it only ever holds a view the user chose --
  // never one this component set while re-framing.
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
  };

  // Before the early return below: hooks cannot be called conditionally.
  const drawn = useMemo(
    () => (geometry ? makeDrawnSites(geometry, repeats) : []),
    [geometry, repeats[0], repeats[1], repeats[2]],
  );
  const view = useMemo(
    () =>
      geometry
        ? framing(geometry, repeats)
        : {center: [0, 0, 0] as [number, number, number], radius: 1.0},
    [geometry, repeats[0], repeats[1], repeats[2]],
  );
  // Depends only on the prim, so the shades stay put as the view is changed.
  const occupantColors = useMemo(
    () => (geometry ? makeOccupantColors(geometry) : {}),
    [geometry],
  );
  // Color, size, and highlight state per site, so the per-atom loops do no
  // color parsing and no attribute matching however large the block is.
  const siteDraw = useMemo(
    () =>
      geometry
        ? makeSiteDrawParams(
            geometry,
            occupantColors,
            colorBy,
            highlight,
            selectedColorFactor,
          )
        : [],
    [geometry, occupantColors, colorBy, highlight, selectedColorFactor],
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
      <div
        style={{
          height,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        No prim.
      </div>
    );
  }

  // The view is laid out with margins rather than a width: a block fills what
  // is left of the page, so a wider window makes the view wider rather than
  // the gutters.
  const hoveredSite = hovered === null ? null : drawn[hovered];
  const n_highlighted =
    highlight === null
      ? drawn.length
      : drawn.filter((item) =>
          siteAttributeMatches(item.site, highlight.attribute, highlight.value),
        ).length;

  return (
    <div style={{marginLeft: gutter, marginRight: gutter}}>
      <div style={{fontSize: 13, marginBottom: 4}}>
        {`${geometry.sites.length} basis site(s) in `}
        {`${repeats[0]}x${repeats[1]}x${repeats[2]} unit cell(s) `}
        {`(${drawn.length} site(s) drawn`}
        {highlight === null ? "" : `, ${n_highlighted} highlighted`}
        {`)`}
      </div>
      <div style={{height, width: "100%", border: "1px solid #dddddd"}}>
        {/* Drawn only when something changes: a prim sits still most of the
            time, and redrawing a large block sixty times a second to show the
            same picture is the view's largest cost when nothing is happening.
            Every mutation this file makes to a three.js object -- the instance
            matrices, the camera -- has to call `invalidate()` to be seen. */}
        <Canvas dpr={[1, 2]} frameloop="demand">
          {projection === "orthographic" ? (
            <OrthographicCamera makeDefault={true} position={[0, -1, 0]}/>
          ) : (
            <PerspectiveCamera makeDefault={true} fov={45} position={[0, -1, 0]}/>
          )}

          {/* Keyed off the camera, which looks along +x_2 with +x_3 up. */}
          <ambientLight intensity={0.75}/>
          <directionalLight position={[0.6, -1.0, 0.8]} intensity={1.6}/>
          <directionalLight position={[-0.5, 0.8, -0.4]} intensity={0.5}/>

          <CellEdges geometry={geometry} repeats={repeats}/>
          <LatticeVectors geometry={geometry}/>
          <Sites
            siteDraw={siteDraw}
            drawn={drawn}
            highlighting={highlight !== null}
            markerScale={markerScale}
            unhighlightedScale={unhighlightedScale}
            hoverEnabled={hoverEnabled}
            onHover={setHovered}
          />
          <HighlightOutlines
            siteDraw={siteDraw}
            drawn={drawn}
            markerScale={markerScale}
            highlightColor={highlightColor}
            outlineFraction={outlineFraction}
          />

          {hoveredSite && (
            <Html
              position={[
                hoveredSite.coordinate_cart[0],
                hoveredSite.coordinate_cart[1],
                hoveredSite.coordinate_cart[2],
              ]}
              style={{pointerEvents: "none"}}
            >
              <div
                style={{
                  transform: "translate(8px, -50%)",
                  background: "rgba(255,255,255,0.92)",
                  border: "1px solid #cccccc",
                  borderRadius: 3,
                  padding: "2px 6px",
                  fontSize: 12,
                  whiteSpace: "nowrap",
                  lineHeight: 1.4,
                }}
              >
                <div>
                  {`b=${hoveredSite.site.sublattice}, ${hoveredSite.site.site_name}`}
                  {`, cell (${hoveredSite.image.join(", ")})`}
                </div>
                <div>
                  {`occupants: ${hoveredSite.site.occ_dof.join(", ")}`}
                  {hoveredSite.site.local_dof.length > 0 &&
                    `; DoF: ${hoveredSite.site.local_dof.join(", ")}`}
                </div>
                <div>
                  {`site symmetry: ${hoveredSite.site.pointgroup_international}`}
                  {` (${hoveredSite.site.pointgroup_schoenflies})`}
                </div>
                <div>
                  {`x_frac = ${formatCoordinate(hoveredSite.site.coordinate_frac)}`}
                </div>
              </div>
            </Html>
          )}

          <OrbitControls
            ref={controlsRef}
            enablePan={true}
            enableDamping={true}
            onEnd={rememberView}
          />
          <FrameCamera
            center={view.center}
            radius={view.radius}
            // What the view is started over for: a different prim, or the
            // Reset view button. Not the number of cells, and not the
            // projection.
            fitKey={`${geometry.proj_id}|${resetToken}`}
            controlsRef={controlsRef}
            viewRef={viewRef}
          />
          <GizmoHelper alignment="bottom-right" margin={[60, 60]}>
            <GizmoViewport labelColor="white" axisHeadScale={1}/>
          </GizmoHelper>
        </Canvas>
      </div>
      <div style={{marginTop: 6}}>
        {/* Bumping the token changes the fit key, which is what starts the
            view over rather than restoring it. */}
        <button onClick={() => setResetToken((v) => v + 1)}>Reset view</button>
        <span style={{fontSize: 12, marginLeft: 10, color: "#666666"}}>
          {hoverEnabled
            ? "drag to rotate, scroll to zoom, hover a site for its data"
            : `drag to rotate, scroll to zoom, no hover above ${HOVER_LIMIT.toLocaleString()} sites`}
        </span>
      </div>
    </div>
  );
}

export default PrimStructureView;
