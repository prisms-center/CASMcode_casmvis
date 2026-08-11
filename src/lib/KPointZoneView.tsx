// Draw k-points and the first Brillouin zone in 3-D (react-three-fiber).
//
// This is one side of the renderer comparison for 3-D views. The other is
// `bokeh_apps/kpoint_viz.py` in CASMcode_configuration, a rotatable 2-D
// projection built with the house projection machinery. Both are fed the same
// renderer-independent geometry, so what differs is only the rendering.
//
// What the 2-D projection has to fake, and this does not:
//
// - Depth. There is a real depth buffer here, so every facet can be shaded --
//   the Bokeh side draws only the far-side facets, because without depth a
//   dozen translucent layers stack into a wall that hides the k-points inside.
//   k-points behind the far surface are occluded by it, rather than always
//   drawing on top.
// - Rotation. Dragging orbits the camera in the browser; the Bokeh side
//   recomputes a view basis in Python, so every rotation step is a server
//   round trip.

import {useEffect, useMemo, useRef, useState} from "react";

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
  BrillouinZoneData,
  DrawnKPoint,
  KPointGeometryData,
  formatKPointInt,
  makeDrawnKPoints,
} from "./kpointGeometry";

// The highlighted orbit vs. the rest: the same blue as the basis heatmaps'
// positive pole, against a neutral gray that stays in the background. Matched
// to `kpoint_viz.py`, so the two renderers can be compared side by side.
export const HIGHLIGHT_COLOR = "#256abf";
export const OTHER_COLOR = "#b0b0b0";
export const ZONE_COLOR = "#555555";

// k-point sphere radius, as a fraction of the zone's outer radius, at a marker
// scale of 1.
const KPOINT_RADIUS_FRACTION = 0.055;

// Range offered for `markerScale`. Wide enough to go from "just visible" for a
// dense grid to "clearly labeled" for a handful of k-points.
export const MARKER_SCALE_MIN = 0.25;
export const MARKER_SCALE_MAX = 3.0;

// Range offered for `unselectedScale`, the size of a k-point outside the
// selected orbit relative to one inside it. Capped at 1, so the selected orbit
// is never the smaller of the two; at the low end the others shrink to faint
// markers that still show where the rest of the grid lies.
export const UNSELECTED_SCALE_MIN = 0.1;
export const UNSELECTED_SCALE_MAX = 1.0;
export const UNSELECTED_SCALE_DEFAULT = 0.4;

// Fraction of the view that the zone's outer radius is framed to fill.
const FRAMING_MARGIN = 1.25;

// How the scene is projected: "single-point" has one vanishing point, so a
// facet shrinks with distance; "orthographic" has none, so parallel edges of
// the zone stay parallel and equal lengths stay equal, at the cost of the depth
// cue that perspective gives.
export type KPointProjection = "single-point" | "orthographic";

export const PROJECTION_LABELS: Record<KPointProjection, string> = {
  "single-point": "Single point",
  orthographic: "Orthographic",
};

// The zone as shaded faces.
//
// `depthWrite` is off so the translucent faces do not occlude each other in
// draw order, while still being occluded by -- and occluding -- the opaque
// k-point spheres.
function ZoneFacets({zone}: { zone: BrillouinZoneData }) {
  const geometry = useMemo(() => {
    const positions: number[] = [];
    // Each facet is a convex loop, so a triangle fan from its first vertex
    // covers it exactly.
    for (const facet of zone.facets) {
      const loop = facet.vertices;
      for (let i = 1; i + 1 < loop.length; i++) {
        for (const index of [loop[0], loop[i], loop[i + 1]]) {
          const v = zone.vertices[index];
          positions.push(v[0], v[1], v[2]);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.computeVertexNormals();
    return g;
  }, [zone]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshBasicMaterial
        color={ZONE_COLOR}
        transparent={true}
        opacity={0.12}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
    </mesh>
  );
}

// The zone edges.
function ZoneEdges({zone}: { zone: BrillouinZoneData }) {
  const points = useMemo(() => {
    const pts: [number, number, number][] = [];
    for (const [i, j] of zone.edges) {
      const a = zone.vertices[i];
      const b = zone.vertices[j];
      pts.push([a[0], a[1], a[2]]);
      pts.push([b[0], b[1], b[2]]);
    }
    return pts;
  }, [zone]);

  return (
    <Line
      points={points}
      segments={true}
      color={ZONE_COLOR}
      lineWidth={1.5}
      transparent={true}
      opacity={0.85}
    />
  );
}

// Every k-point, as one instanced sphere mesh.
//
// One mesh keeps the draw call count independent of the k-point count, and
// gives the hover test an `instanceId` directly.
function KPoints({
  points,
  highlightOrbitIndex,
  radius,
  unselectedScale,
  onHover,
}: {
  points: DrawnKPoint[];
  highlightOrbitIndex: number | null;
  radius: number;
  unselectedScale: number;
  onHover: (index: number | null) => void;
}) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const kpoints = points;

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) {
      return;
    }
    const matrix = new THREE.Matrix4();
    const color = new THREE.Color();

    kpoints.forEach((drawn, i) => {
      const kpoint = drawn.kpoint;
      // A ghost is the same k-point as its parent, so it takes the parent's
      // orbit -- and is drawn exactly like a real k-point. What it is shows in
      // the hover label, not in the marker.
      const isHighlighted =
        highlightOrbitIndex === null || kpoint.orbit_index === highlightOrbitIndex;
      // Size carries one meaning only: whether the k-point is in the selected
      // orbit. Sizing the orbit representative differently as well -- as the
      // Bokeh side does, 18 px against 14 px -- makes members of one orbit look
      // unequal when they are symmetrically equivalent, and the representative
      // is only a labeling convention. It stays available in the tooltip.
      const scale = radius * (isHighlighted ? 1.0 : unselectedScale);
      matrix.makeScale(scale, scale, scale);
      matrix.setPosition(
        drawn.coordinate_cart[0],
        drawn.coordinate_cart[1],
        drawn.coordinate_cart[2],
      );
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(isHighlighted ? HIGHLIGHT_COLOR : OTHER_COLOR));
    });

    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }
    mesh.computeBoundingSphere();
  }, [kpoints, highlightOrbitIndex, radius, unselectedScale]);

  const handleMove = (event: ThreeEvent<PointerEvent>) => {
    event.stopPropagation();
    onHover(event.instanceId === undefined ? null : event.instanceId);
  };

  return (
    <instancedMesh
      ref={meshRef}
      // `args` sizes the buffers, so remount when the count changes.
      key={kpoints.length}
      args={[undefined, undefined, kpoints.length]}
      onPointerMove={handleMove}
      onPointerOut={() => onHover(null)}
    >
      <sphereGeometry args={[1.0, 24, 16]}/>
      <meshStandardMaterial roughness={0.45} metalness={0.0}/>
    </instancedMesh>
  );
}

// Distance from the origin to the farthest zone vertex.
//
// This, and not `inner_radius`, is what the camera has to clear: the two agree
// for a nearly spherical zone like the FCC truncated octahedron, but an
// anisotropic zone is much wider than its inner radius -- the HCP hexagonal
// prism reaches about 2.4 times further -- and framing on the inner radius
// crops it.
function outerRadius(zone: BrillouinZoneData): number {
  let r2 = 0.0;
  for (const v of zone.vertices) {
    r2 = Math.max(r2, v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  }
  return Math.sqrt(r2);
}

// Frame the camera on a zone of the given size.
//
// The initial view looks along +x_2 with +x_3 up, so +x_1 runs to the right --
// the same orientation as the default view basis on the Bokeh side.
//
// Runs when the scale changes -- a different prim -- and whenever `resetToken`
// changes, which is how the Reset view button gets back to the initial camera.
function FrameCamera({
  radius,
  resetToken,
  controlsRef,
}: {
  radius: number;
  resetToken: number;
  controlsRef: React.MutableRefObject<any>;
}) {
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  useEffect(() => {
    const d = radius * 3.0;
    const controls = controlsRef.current;

    // Flush any momentum left over from a drag first. OrbitControls keeps a
    // damped `sphericalDelta` and applies it on the next update, which would
    // otherwise be added on top of the camera placed just below and leave the
    // "reset" view slightly off axis.
    let damping = false;
    if (controls) {
      damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
    }

    // `up` must be set before the controls update: OrbitControls derives its
    // spherical coordinates from it, so this is what makes +x_3 the vertical
    // axis to orbit about rather than the three.js default of +x_2.
    camera.up.set(0, 0, 1);
    camera.position.set(0, -d, 0);
    camera.near = Math.max(d * 0.01, 1e-4);
    camera.far = d * 40.0;

    if ((camera as THREE.OrthographicCamera).isOrthographicCamera) {
      // An orthographic camera's distance does not set the apparent size, so
      // it is framed with zoom instead. r3f sizes the frustum in pixels, so
      // `min(width, height) / zoom` is the world extent that fits either way.
      const extent = 2.0 * radius * FRAMING_MARGIN;
      (camera as THREE.OrthographicCamera).zoom =
        Math.min(size.width, size.height) / extent;
    }

    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();

    if (controls) {
      controls.target.set(0, 0, 0);
      controls.update();
      controls.enableDamping = damping;
    }
  }, [radius, resetToken, camera, controlsRef, size.width, size.height]);

  return null;
}

export interface KPointZoneViewProps {
  geometry: KPointGeometryData | null;

  // Orbit to highlight; null highlights every k-point.
  highlightOrbitIndex?: number | null;

  projection?: KPointProjection;

  // Also draw the reciprocal lattice images of k-points on the zone boundary.
  showGhosts?: boolean;

  // Multiplies the k-point marker radius; 1 is the default size.
  markerScale?: number;

  // Radius of a k-point outside the selected orbit, relative to one inside it.
  // Has no visible effect when no orbit is selected, since everything counts as
  // selected then.
  unselectedScale?: number;

  height?: number;
}

export function KPointZoneView({
  geometry,
  highlightOrbitIndex = null,
  projection = "single-point",
  showGhosts = false,
  markerScale = 1.0,
  unselectedScale = UNSELECTED_SCALE_DEFAULT,
  height = 460,
}: KPointZoneViewProps) {
  const controlsRef = useRef<any>(null);
  const [resetToken, setResetToken] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);

  // Before the early return below: hooks cannot be called conditionally.
  const points = useMemo(
    () => (geometry ? makeDrawnKPoints(geometry, showGhosts) : []),
    [geometry, showGhosts],
  );

  if (!geometry) {
    return (
      <div style={{height, display: "flex", alignItems: "center", justifyContent: "center"}}>
        No geometry.
      </div>
    );
  }

  // The outer radius both frames the camera and sets the marker size, so a
  // marker covers the same fraction of the view whatever the prim -- matching
  // the Bokeh side, whose markers are a fixed number of pixels.
  const framingRadius = outerRadius(geometry.zone);
  const hoveredPoint = hovered === null ? null : points[hovered];

  // Counted over the k-points themselves, not the spheres: a ghost is not an
  // additional k-point, it is the same one drawn at another of its images.
  const n_shown = geometry.kpoints.filter(
    (kpoint) =>
      highlightOrbitIndex === null || kpoint.orbit_index === highlightOrbitIndex,
  ).length;
  const n_ghosts = points.length - geometry.kpoints.length;

  return (
    <div style={{width: "100%"}}>
      <div style={{fontSize: 13, marginBottom: 4}}>
        {`k-points in the first Brillouin zone `}
        {`(${geometry.kpoints.length} k-point(s), ${n_shown} highlighted`}
        {n_ghosts > 0 ? `, ${n_ghosts} boundary image(s)` : ""}
        {`)`}
      </div>
      <div style={{height, width: "100%", border: "1px solid #dddddd"}}>
        <Canvas dpr={[1, 2]}>
          {projection === "orthographic" ? (
            <OrthographicCamera makeDefault={true} position={[0, -1, 0]}/>
          ) : (
            <PerspectiveCamera makeDefault={true} fov={45} position={[0, -1, 0]}/>
          )}

          {/* Keyed off the camera, which looks along +x_2 with +x_3 up. */}
          <ambientLight intensity={0.75}/>
          <directionalLight position={[0.6, -1.0, 0.8]} intensity={1.6}/>
          <directionalLight position={[-0.5, 0.8, -0.4]} intensity={0.5}/>

          <ZoneFacets zone={geometry.zone}/>
          <ZoneEdges zone={geometry.zone}/>
          <KPoints
            points={points}
            highlightOrbitIndex={highlightOrbitIndex}
            radius={framingRadius * KPOINT_RADIUS_FRACTION * markerScale}
            unselectedScale={unselectedScale}
            onHover={setHovered}
          />

          {hoveredPoint && (
            <Html
              position={[
                hoveredPoint.coordinate_cart[0],
                hoveredPoint.coordinate_cart[1],
                hoveredPoint.coordinate_cart[2],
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
                }}
              >
                {`orbit ${hoveredPoint.kpoint.orbit_index + 1}, k=${formatKPointInt(hoveredPoint.kpoint.kpoint_int)}`}
                {hoveredPoint.kpoint.is_orbit_representative && " (representative)"}
                {hoveredPoint.kpoint.n_boundary_facets > 0 &&
                  `, on ${hoveredPoint.kpoint.n_boundary_facets} zone facet(s)`}
                {/* The marker is identical to a real k-point, so the label is
                    the only place the image shows. */}
                {hoveredPoint.is_ghost && " — boundary image"}
              </div>
            </Html>
          )}

          <OrbitControls ref={controlsRef} enablePan={true} enableDamping={true}/>
          <FrameCamera radius={framingRadius} resetToken={resetToken} controlsRef={controlsRef}/>
          <GizmoHelper alignment="bottom-right" margin={[60, 60]}>
            <GizmoViewport labelColor="white" axisHeadScale={1}/>
          </GizmoHelper>
        </Canvas>
      </div>
      <div style={{marginTop: 6}}>
        <button onClick={() => setResetToken((v) => v + 1)}>Reset view</button>
        <span style={{fontSize: 12, marginLeft: 10, color: "#666666"}}>
          drag to rotate, scroll to zoom
        </span>
      </div>
    </div>
  );
}

export default KPointZoneView;
