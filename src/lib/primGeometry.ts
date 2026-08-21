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

// A transformation matrix to a supercell, by its rows. The superlattice is
// `S = P T`, for `P` the prim lattice with its vectors as columns.
export type TransformationMatrix = [
  [number, number, number],
  [number, number, number],
  [number, number, number],
];

export const IDENTITY_TRANSFORMATION: TransformationMatrix = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

// Which unit cells make up a supercell, and the shape it takes.
//
// Mirrors `SupercellResponse` in casm.vis.api.prim. Nothing here is worked out
// in the browser: which unit cells are in a supercell is CASM's answer to give,
// and `xtal.UnitCellIndexConverter` is what gives it.
export interface SupercellData {
  proj_id: string;

  transformation_matrix_to_super: number[][];

  // The number of prim unit cells, `abs(det(T))`.
  n_unitcells: number;

  // The unit cell indices (i, j, k), one per unit cell of the supercell.
  lattice_points: number[][];

  // Where each drawn site sits, when "supercell" placement was asked for, and
  // null otherwise. One per drawn site, cell-major and basis-minor: entry
  // `c * n_basis + b` is the translation for basis site `b` of cell `c`. These
  // differ from `lattice_points` because bringing a site inside the
  // parallelepiped moves it by a superlattice translation of its own, which
  // the rest of its cell does not share.
  site_lattice_points: number[][] | null;

  // The periodic images that close the cells drawn -- the "ghost" sites. A
  // site on a face, edge, or corner of its cell has images on the opposite
  // faces, and a renderer that draws each site once leaves them out: the
  // corner site most prims have is drawn at one corner of a cell that has
  // eight.
  //
  // Which basis site each image is of, and the lattice translation to apply to
  // it: an image is described exactly as a drawn site is, so it is placed by
  // the same arithmetic and carried by an applied operation with everything
  // else. CASM decides which they are; see `make_ghost_sites` in
  // casm.vis.api.prim.
  //
  // Optional, as the fields they answer are: a supercell whose sites are all
  // clear of the cell faces says so with an empty list, and a server too old
  // to have been asked says nothing at all.
  ghost_sublattices?: number[];
  ghost_lattice_points?: number[][];

  // The superlattice vectors, each in Cartesian coordinates, as the rows of
  // this list -- matching `PrimGeometryData.lattice_vectors`.
  superlattice_vectors: number[][];
}

// The determinant, which is the number of unit cells the supercell holds. A
// matrix with a determinant of zero is not a supercell at all, and is the one
// case worth catching before asking the server about it.
export function transformationDeterminant(T: TransformationMatrix): number {
  return (
    T[0][0] * (T[1][1] * T[2][2] - T[1][2] * T[2][1]) -
    T[0][1] * (T[1][0] * T[2][2] - T[1][2] * T[2][0]) +
    T[0][2] * (T[1][0] * T[2][1] - T[1][1] * T[2][0])
  );
}

// The matrix as the query parameter the supercell route takes: nine entries,
// in row order. Also the cache key, on both sides.
export function transformationParam(T: TransformationMatrix): string {
  return T.flat().join(",");
}

// The canonical form of a supercell.
//
// Mirrors `CanonicalSupercellResponse` in casm.vis.api.prim. This is the
// *supercell's* canonical form, from the prim crystal point group, not the
// lattice's from the lattice point group: a prim of lower symmetry than its
// own lattice has the smaller group, and the lattice's answer could name a
// supercell that is not equivalent under the prim's symmetry at all.
export interface CanonicalSupercellData {
  proj_id: string;

  transformation_matrix_to_super: number[][];

  canonical_transformation_matrix_to_super: number[][];

  is_canonical: boolean;
}

export async function fetchCanonicalSupercell(
  proj_id: string,
  T: TransformationMatrix,
): Promise<CanonicalSupercellData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/prim/supercell/canonical/`,
    {params: {T: transformationParam(T)}},
  );
  return response.data as CanonicalSupercellData;
}

// One run of equivalent supercells, each the image of the one before it under
// a single symmetry operation.
//
// Mirrors `EquivalentSupercellBlock` in casm.vis.api.prim.
export interface EquivalentSupercellBlock {
  // Index into the prim factor group of the operation the run steps by. Runs
  // that share it step by the same operation.
  generator: number;

  size: number;

  // The position of the first supercell in the run, which is contiguous.
  first: number;

  // The rotation the run steps by, as CASM describes it, e.g. "4⁺ x, 0, 0".
  description: string;

  // The Cartesian unit vector along that rotation's axis, or the normal of its
  // mirror plane, to aim a view down. All zeros when the operation has no
  // axis: the identity and the inversion.
  axis: number[];
}

// Transforms an integral site coordinate `(b, i, j, k)` by one operation, in
// integer arithmetic alone.
//
// Mirrors `IntegralSiteCoordinateRepData` in casm.vis.api.prim, which mirrors
// `libcasm.xtal.IntegralSiteCoordinateRep.to_dict()`. For a site of
// sublattice `b` and unit cell indices `u`, the operation carries it to
// sublattice `sublattice_after[b]` and unit cell indices
// `matrix_frac @ u + tau_frac[b]` -- exact, and the counterpart of `matrix`
// and `translation` below, which move a Cartesian coordinate and need a
// tolerance to say which site it landed on.
export interface SiteCoordinateRepData {
  // The sublattice each sublattice is carried to, by index: sublattice `b` is
  // carried to `sublattice_after[b]`.
  sublattice_after: number[];

  // The integer matrix P^-1 R P applied to unit cell indices, as its rows.
  matrix_frac: number[][];

  // The unit cell indices added after `matrix_frac`, by the initial
  // sublattice: sublattice `b` picks up `tau_frac[b]`.
  tau_frac: number[][];
}

// What one operation of the prim factor group does to a supercell.
//
// Mirrors `SupercellOperation` in casm.vis.api.prim.
export interface SupercellOperationData {
  // Index of the operation in the prim factor group.
  operation: number;

  // The operation whole, in fractional coordinates, as CASM writes it -- so a
  // fractional translation shows as the fraction it is, e.g.
  // "6⁺ (0 0 1/2) 0.3333333, 0.6666666, z".
  description: string;

  // The Cartesian unit vector along the operation's axis, or the normal of its
  // mirror plane. All zeros when the operation has no axis: the identity and
  // the inversion. The translation does not affect it.
  axis: number[];

  // "identity", "rotation", "screw", "mirror", "glide", "rotoinversion", or
  // "inversion": what kind of operation it is, which says how to read `axis`
  // and so how to aim a view by it. A screw is a rotation and a glide a mirror
  // as far as the axis goes; what separates them is the translation.
  op_type: string;

  // The Cartesian matrix of the operation's rotation, as its rows. With
  // `translation` it is the whole operation: an atom at Cartesian x is carried
  // to R x + tau, which is what animating the atoms needs.
  matrix: number[][];

  // The operation's Cartesian translation: zero for a symmorphic operation, a
  // fraction of a lattice vector for a screw or a glide. It moves no lattice,
  // so `transformation_matrix_to_super` does not depend on it -- it is what
  // moves the atoms.
  translation: number[];

  // The operation's inverse, whose image is the step back.
  inverse: number;

  // How many distinct supercells the powers of this operation reach, counting
  // the one it is applied to. Taken from that supercell, not from the orbit as
  // a whole: one operation can reach four supercells from one member of the
  // orbit and two from another, so this is what stepping from here will do.
  n_distinct: number;

  // The supercell this operation carries the one asked about onto: its image,
  // the same cell moved by the operation. An improper operation gives back a
  // left-handed cell, which the view draws as readily as a right-handed one --
  // the inversion, for instance, gives the cell reflected through the origin.
  transformation_matrix_to_super: number[][];

  // Transforms an integral site coordinate `(b, i, j, k)` by this operation,
  // exactly.
  site_rep: SiteCoordinateRepData;
}

// The supercells symmetrically equivalent to one supercell.
//
// Mirrors `EquivalentSupercellsResponse` in casm.vis.api.prim: the same
// supercell in each of its orientations under the prim crystal point group.
export interface EquivalentSupercellsData {
  proj_id: string;

  transformation_matrix_to_super: number[][];

  // One matrix per equivalent supercell, ordered by the cyclic subgroups that
  // relate them: a run stepped through by one symmetry operation, then a run
  // stepped through by another. Each is the image of the matrix asked about,
  // so every cell is the same shape turned, and all share its handedness.
  transformation_matrices: number[][][];

  // The runs the order is built from, covering every position once.
  blocks: EquivalentSupercellBlock[];

  // Every operation of the prim factor group, in that group's order, with what
  // it does to the supercell asked about -- so any of them can be applied, not
  // only the few the ordering is built from.
  operations: SupercellOperationData[];

  // Which of them the supercell asked about is; its own matrix appears there
  // unchanged. The order belongs to the orbit, not to the supercell asked
  // about, so stepping and asking again visits each of them exactly once.
  index: number;
}

export async function fetchEquivalentSupercells(
  proj_id: string,
  T: TransformationMatrix,
): Promise<EquivalentSupercellsData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/prim/supercell/equivalents/`,
    {params: {T: transformationParam(T)}},
  );
  return response.data as EquivalentSupercellsData;
}

// The conventional cell of the prim lattice.
//
// Mirrors `ConventionalCell` in casm.vis.api.prim. Only a centred lattice has
// one to report: the conventional cell of an uncentred lattice is the prim
// cell itself, and the response says so with a null.
export interface ConventionalCellData {
  // The integer matrix `T` with `C = P T`, by its rows. Its determinant is the
  // number of primitive cells the conventional cell holds -- 2 for a
  // body-centred lattice, 4 for a face-centred one.
  transformation_matrix_to_conventional: number[][];

  // Its lattice vectors, each in Cartesian coordinates, as the rows -- in the
  // prim's own orientation and not spglib's standard one, so the two cells can
  // be read against each other.
  lattice_vectors: number[][];
}

// The symmetry of one cell of the prim: its factor group, named.
//
// Mirrors `CellSymmetry` in casm.vis.api.prim. The symbols are spglib's and so
// are ASCII -- `Fm-3m`, `m-3m`. How an overbar is to be written in a space
// group symbol is under review in the design notes, and nothing converts them
// today.
export interface CellSymmetryData {
  n_operations: number;
  space_group: string | null;
  space_group_number: number | null;
  point_group: string | null;
}

// What the symmetry of a project's prim and of its lattice is called.
//
// Mirrors `PrimSymmetryResponse` in casm.vis.api.prim. All of it is settled by
// the prim alone, so it is asked for once per project.
export interface PrimSymmetryData {
  proj_id: string;

  // The Hermann-Mauguin symbol of the prim *lattice's* point group, which is a
  // larger group than the prim's own crystal point group whenever the basis
  // has less symmetry than the lattice it sits on.
  lattice_point_group: string | null;

  conventional: ConventionalCellData | null;

  prim: CellSymmetryData;
}

export async function fetchPrimSymmetry(proj_id: string): Promise<PrimSymmetryData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/prim/symmetry/`,
  );
  return response.data as PrimSymmetryData;
}

// The factor group of one supercell, named.
//
// Mirrors `SupercellSymmetryResponse` in casm.vis.api.prim. The route answers
// from the lattice alone -- the operations of the prim factor group that leave
// the superlattice invariant, with a spglib lookup on top -- so it costs the
// same for a supercell of a thousand cells as for one of two, and builds no
// `Supercell`.
export interface SupercellSymmetryData {
  proj_id: string;
  transformation_matrix_to_super: number[][];
  symmetry: CellSymmetryData;
}

export async function fetchSupercellSymmetry(
  proj_id: string,
  T: TransformationMatrix,
): Promise<SupercellSymmetryData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/prim/supercell/symmetry/`,
    {params: {T: transformationParam(T)}},
  );
  return response.data as SupercellSymmetryData;
}

// Where the sites are placed. "cell" leaves each basis site in the unit cell
// that carries it; "supercell" brings every site inside the superlattice
// parallelepiped. Which is wanted depends on which cells are being outlined --
// see `SITE_PLACEMENT_FOR_CELL_LINES`.
export type PrimSitePlacement = "cell" | "supercell";

// Fetch the unit cells of a supercell of a project's prim.
export async function fetchSupercell(
  proj_id: string,
  T: TransformationMatrix,
  within: PrimSitePlacement = "cell",
): Promise<SupercellData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/prim/supercell/`,
    {params: {T: transformationParam(T), within}},
  );
  return response.data as SupercellData;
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

// Format a coordinate for a label.
//
// A value that rounds to zero is shown as zero and not as "-0.000": adding
// zero to negative zero gives positive zero, which is the one arithmetic that
// tells the two apart.
export function formatCoordinate(coordinate: number[], digits: number = 3): string {
  return `(${coordinate
    .map((x) => (Number(x.toFixed(digits)) + 0).toFixed(digits))
    .join(", ")})`;
}
