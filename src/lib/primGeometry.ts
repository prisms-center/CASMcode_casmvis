// The prim geometry payload served by casm-api-server.
//
// Mirrors `PrimResponse` in casm.vis.api.prim: the lattice, the basis sites,
// and how to draw each chemical species. Cartesian coordinates are in
// Angstroms, so sites and lattice are drawn in one frame with no conversion.

import axios from "axios";

import {getApiServerUrl} from "../functions";

// How to draw one chemical species.
export interface SpeciesDrawParams {
  color: string;

  // Nominal atomic radius, in pm. See `siteRadius`.
  radius_pm: number;
}

// One basis site of the prim.
export interface PrimSiteInfo {
  // Index of the site in the prim basis.
  sublattice: number;

  label: number;

  // Sites sharing this are symmetrically equivalent.
  asymmetric_unit_index: number;

  // Name of the asymmetric unit: "s1", "s2", ...
  site_name: string;

  coordinate_frac: number[];

  // Cartesian coordinate, in Angstroms.
  coordinate_cart: number[];

  // The occupants allowed on the site, and their chemical names.
  occ_dof: string[];
  occ_dof_chemical_name: string[];

  // The first allowed occupant, which is what the site is drawn as.
  default_occ: string;
  default_chemical_name: string;

  // Names of the site's local continuous DoF (e.g. "disp").
  local_dof: string[];

  pointgroup_international: string;
  pointgroup_schoenflies: string;
}

export interface PrimGeometryData {
  proj_id: string;

  // The lattice vectors a, b, c, each in Cartesian coordinates. Note that
  // these are the rows of this array, while CASM's lattice column vector
  // matrix holds them as columns.
  lattice_vectors: number[][];

  sites: PrimSiteInfo[];

  species: Record<string, SpeciesDrawParams>;
}

// Fetch the lattice and basis of a project's prim.
export async function fetchPrimGeometry(proj_id: string): Promise<PrimGeometryData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(`${apiServerUrl}/casm/project/${proj_id}/prim/`);
  return response.data as PrimGeometryData;
}

// Radius to draw a site at, in Angstroms.
//
// `radius_pm / 200` is what the Bokeh view draws -- half the nominal atomic
// radius, converted from pm -- so at a marker scale of 1 a species is the same
// size in either renderer. A species the prim does not list falls back to a
// middling radius rather than vanishing.
const FALLBACK_RADIUS_PM = 175.0;
const FALLBACK_COLOR = "#b0b0b0";

export function siteRadius(
  geometry: PrimGeometryData,
  site: PrimSiteInfo,
): number {
  const params = geometry.species[site.default_chemical_name];
  return (params ? params.radius_pm : FALLBACK_RADIUS_PM) / 200.0;
}

export function siteSpeciesColor(
  geometry: PrimGeometryData,
  site: PrimSiteInfo,
): string {
  const params = geometry.species[site.default_chemical_name];
  return params ? params.color : FALLBACK_COLOR;
}

// How far the shades of one species' color spread, as a fraction of the way to
// black and to white. Wide enough to tell two occupants apart, narrow enough
// that both still read as the same species.
const SHADE_RANGE = 0.35;

// Shift a hex color toward black (factor < 0) or white (factor > 0).
//
// The same shift `casm.project.plot.adjust_color` applies, so a color adjusted
// here is the color the Bokeh view would produce for the same factor -- which
// is what lets the two views darken a highlighted site identically.
export function adjustColor(color: string, factor: number): string {
  let hex = color.trim().replace("#", "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (hex.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(hex)) {
    // A named CSS color, or something unexpected: better unshaded than wrong.
    return color;
  }

  const shifted = [0, 2, 4].map((i) => {
    const x = parseInt(hex.slice(i, i + 2), 16) / 255.0;
    const y = factor < 0 ? x * (1.0 + factor) : x + (1.0 - x) * factor;
    return Math.round(Math.min(Math.max(y, 0.0), 1.0) * 255)
      .toString(16)
      .padStart(2, "0");
  });
  return `#${shifted.join("")}`;
}

// A color for each occupant of the prim, by occupant name.
//
// The species table is keyed by chemical name, so occupants that share one --
// "Mg1" and "Mg2", or a molecule in two orientations -- have no color of their
// own. Each gets a shade of its species color instead: they stay recognizable
// as the same species, and a prim whose occupant names are simply its chemical
// names is colored exactly as coloring by chemical name would.
export function makeOccupantColors(
  geometry: PrimGeometryData,
): Record<string, string> {
  // The chemical name of every occupant allowed anywhere in the prim, not only
  // the default ones, so an occupant keeps its color whichever site it is on.
  const chemicalName: Record<string, string> = {};
  for (const site of geometry.sites) {
    site.occ_dof.forEach((name, i) => {
      chemicalName[name] = site.occ_dof_chemical_name[i];
    });
  }

  const names_by_chemical: Record<string, string[]> = {};
  for (const [name, chemical] of Object.entries(chemicalName)) {
    (names_by_chemical[chemical] ??= []).push(name);
  }

  const colors: Record<string, string> = {};
  for (const [chemical, names] of Object.entries(names_by_chemical)) {
    const params = geometry.species[chemical];
    const base = params ? params.color : FALLBACK_COLOR;
    names.sort();
    names.forEach((name, i) => {
      colors[name] =
        names.length === 1
          ? base
          : adjustColor(
              base,
              -SHADE_RANGE + (2.0 * SHADE_RANGE * i) / (names.length - 1),
            );
    });
  }
  return colors;
}

// --- Site attributes ---
//
// What a site can be colored or highlighted by. These are the attributes the
// Bokeh prim view offers, with the same labels, so the two views describe the
// prim the same way.

export type PrimSiteAttributeType = "str" | "list_str";

export interface PrimSiteAttribute {
  // Key into `PrimSiteInfo`.
  key: string;

  label: string;

  // "str" is a single value per site; "list_str" is a list, and a site matches
  // if the value is in it.
  type: PrimSiteAttributeType;
}

export const SITE_ATTRIBUTES: PrimSiteAttribute[] = [
  {key: "sublattice", label: "Sublattice index", type: "str"},
  {key: "site_name", label: "Equivalent sites", type: "str"},
  {key: "default_occ", label: "Default occupant", type: "str"},
  {
    key: "default_chemical_name",
    label: "Default occupant (chemical name)",
    type: "str",
  },
  {key: "occ_dof", label: "Allowed occupant", type: "list_str"},
  {
    key: "occ_dof_chemical_name",
    label: "Allowed occupant (chemical name)",
    type: "list_str",
  },
  {key: "local_dof", label: "Continuous DoF", type: "list_str"},
  {
    key: "pointgroup_international",
    label: "Site symmetry (International)",
    type: "str",
  },
  {key: "pointgroup_schoenflies", label: "Site symmetry (Schoenflies)", type: "str"},
];

// The value offered for a list attribute that is empty on a site -- a site with
// no continuous DoF, say. Without it those sites could not be selected at all.
export const EMPTY_LIST_VALUE = "(None)";

export function getSiteAttribute(key: string): PrimSiteAttribute | null {
  return SITE_ATTRIBUTES.find((attribute) => attribute.key === key) ?? null;
}

// The values of an attribute over the prim's sites, in menu order.
export function siteAttributeValues(
  sites: PrimSiteInfo[],
  attribute: PrimSiteAttribute,
): string[] {
  const values: string[] = [];
  const add = (value: string) => {
    if (!values.includes(value)) {
      values.push(value);
    }
  };

  if (attribute.type === "str") {
    for (const site of sites) {
      add(String((site as any)[attribute.key]));
    }
  } else {
    add(EMPTY_LIST_VALUE);
    for (const site of sites) {
      for (const item of (site as any)[attribute.key] as string[]) {
        add(item);
      }
    }
  }

  // Numerically when the values are numbers -- the sublattice index -- so a
  // prim with more than ten sublattices does not list 10 before 2.
  const numeric = values.every((value) => value !== "" && !isNaN(Number(value)));
  values.sort(numeric ? (x, y) => Number(x) - Number(y) : undefined);
  return values;
}

// The value to start on when an attribute is chosen: the first one that
// matches a site, so choosing an attribute highlights something. Without this
// a list attribute would start on `EMPTY_LIST_VALUE`, which sorts first and
// usually matches nothing.
export function defaultAttributeValue(
  sites: PrimSiteInfo[],
  attribute: PrimSiteAttribute,
): string {
  const values = siteAttributeValues(sites, attribute);
  const match = values.find((value) =>
    sites.some((site) => siteAttributeMatches(site, attribute, value)),
  );
  return match ?? "";
}

export function siteAttributeMatches(
  site: PrimSiteInfo,
  attribute: PrimSiteAttribute,
  value: string,
): boolean {
  if (attribute.type === "str") {
    return String((site as any)[attribute.key]) === value;
  }
  const items = (site as any)[attribute.key] as string[];
  if (value === EMPTY_LIST_VALUE) {
    return items.length === 0;
  }
  return items.includes(value);
}

// --- Drawing ---

// One sphere to draw: a basis site, in one of the unit cells drawn.
export interface DrawnSite {
  site: PrimSiteInfo;

  // Which unit cell the site is drawn in, as (i, j, k) multiples of the
  // lattice vectors.
  image: [number, number, number];

  coordinate_cart: number[];
}

// The basis sites, repeated over a block of `repeats` unit cells.
//
// Every site is drawn once per cell and no more: a site at the cell origin is
// not repeated at the other corners of its cell, since those are the same site
// of neighboring cells, drawn when those cells are.
export function makeDrawnSites(
  geometry: PrimGeometryData,
  repeats: [number, number, number],
): DrawnSite[] {
  const [a, b, c] = geometry.lattice_vectors;
  const drawn: DrawnSite[] = [];

  for (let i = 0; i < repeats[0]; i++) {
    for (let j = 0; j < repeats[1]; j++) {
      for (let k = 0; k < repeats[2]; k++) {
        for (const site of geometry.sites) {
          const r = site.coordinate_cart;
          drawn.push({
            site,
            image: [i, j, k],
            coordinate_cart: [
              r[0] + i * a[0] + j * b[0] + k * c[0],
              r[1] + i * a[1] + j * b[1] + k * c[1],
              r[2] + i * a[2] + j * b[2] + k * c[2],
            ],
          });
        }
      }
    }
  }

  return drawn;
}

// Format a coordinate for a label.
export function formatCoordinate(coordinate: number[], digits: number = 3): string {
  return `(${coordinate.map((x) => x.toFixed(digits)).join(", ")})`;
}
