// The k-point geometry payload served by casm-api-server.
//
// Mirrors `KPointGeometry.to_dict` in libcasm.configuration._kpoint_geometry,
// wrapped by casm.vis.api.kpoint. Cartesian coordinates share the 2*pi frame of
// the reciprocal lattice, so k-points and the zone are drawn in one frame with
// no conversion.

import axios from "axios";

import {getApiServerUrl} from "../functions";

// One face of the zone polytope.
export interface BrillouinZoneFacet {
  // Outward normal of the facet plane.
  normal: number[];

  // Distance from the origin to the facet plane.
  distance: number;

  // Indices into `BrillouinZoneData.vertices`, in loop order around the facet.
  vertices: number[];
}

// The first Brillouin zone, as a polytope.
export interface BrillouinZoneData {
  // Cartesian coordinates of the zone vertices.
  vertices: number[][];

  facets: BrillouinZoneFacet[];

  // Pairs of indices into `vertices`.
  edges: number[][];

  // Distance to the nearest facet: a scale for framing the view.
  inner_radius: number;
}

// One k-point to draw.
export interface FoldedKPointData {
  // Integral k-point coordinate (D, N1, N2, N3), the k-point's exact label.
  kpoint_int: number[];

  // Position of its orbit in `KPointGeometryData.orbits`.
  orbit_index: number;

  is_orbit_representative: boolean;

  // Cartesian coordinates, folded into the first Brillouin zone.
  coordinate_cart: number[];

  // Number of zone facets the k-point lies on; zero in the interior.
  n_boundary_facets: number;
}

// One k-point orbit (star), enough to label it in a menu.
export interface KPointOrbitInfo {
  index: number;
  kpoint_int: number[];
  multiplicity: number;
  is_real_kpoint: boolean;
}

export interface KPointGeometryData {
  proj_id: string;
  dof_key: string;
  n: number;
  zone: BrillouinZoneData;
  kpoints: FoldedKPointData[];
  orbits: KPointOrbitInfo[];
}

// Format an integral k-point coordinate the way the Bokeh view labels it.
export function formatKPointInt(kpoint_int: number[]): string {
  return `(${kpoint_int.join(", ")})`;
}

// One sphere to draw: a folded k-point, or one of its boundary images.
export interface DrawnKPoint {
  // The k-point this is, or is an image of. Ghosts share their parent's label,
  // orbit, and representative flag -- an image is the same k-point.
  kpoint: FoldedKPointData;

  coordinate_cart: number[];

  is_ghost: boolean;
}

// Deciding whether a k-point lies on a facet plane. Relative to the zone size,
// since these are exact coincidences blurred only by float round-trip.
const BOUNDARY_TOL_FRACTION = 1e-6;

// The folded k-points, optionally with their "ghost" images on the zone
// boundary.
//
// No extra data is needed from the server for this. A zone facet plane is the
// perpendicular bisector of a reciprocal lattice vector `G`, and the payload
// gives each facet as an outward unit normal `n` and an origin distance `d`
// with the plane at `n . k == d`, so that `G = 2 d n`. A k-point on that plane
// therefore has an equally near image at `k - 2 d n`, which is what
// `BrillouinZone.equally_near_images` computes in Python from the
// `voronoi_table` rows.
//
// One image is produced per facet plane the k-point lies on -- one on a face,
// two on an edge, three or more at a vertex, matching the k-point's
// `n_boundary_facets`. Images related by a *combination* of reciprocal lattice
// vectors are not included; they are generally not equally near the origin.
export function makeDrawnKPoints(
  geometry: KPointGeometryData,
  includeGhosts: boolean,
): DrawnKPoint[] {
  const drawn: DrawnKPoint[] = geometry.kpoints.map((kpoint) => ({
    kpoint,
    coordinate_cart: kpoint.coordinate_cart,
    is_ghost: false,
  }));

  if (!includeGhosts) {
    return drawn;
  }

  const tol = BOUNDARY_TOL_FRACTION * geometry.zone.inner_radius;

  for (const kpoint of geometry.kpoints) {
    // Interior k-points have no images on the boundary.
    if (kpoint.n_boundary_facets === 0) {
      continue;
    }
    const k = kpoint.coordinate_cart;
    for (const facet of geometry.zone.facets) {
      const n = facet.normal;
      const excess = n[0] * k[0] + n[1] * k[1] + n[2] * k[2] - facet.distance;
      if (Math.abs(excess) > tol) {
        continue;
      }
      const g = 2.0 * facet.distance;
      drawn.push({
        kpoint,
        coordinate_cart: [k[0] - g * n[0], k[1] - g * n[1], k[2] - g * n[2]],
        is_ghost: true,
      });
    }
  }

  return drawn;
}

// Fetch the zone and k-point orbits of a project's prim.
//
// `dof_key` may be omitted, in which case the server uses one of the prim's own
// local DoF. `n` is the k-point grid division along each primitive reciprocal
// axis; the server caps it.
export async function fetchKPointGeometry(
  proj_id: string,
  n: number,
  dof_key?: string,
): Promise<KPointGeometryData> {
  const apiServerUrl: string = await getApiServerUrl();
  const params: Record<string, string> = {n: String(n)};
  if (dof_key) {
    params.dof_key = dof_key;
  }
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/kpoint/geometry/`,
    {params},
  );
  return response.data as KPointGeometryData;
}
