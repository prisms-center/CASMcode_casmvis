// The enumeration payloads served by casm-api-server.
//
// Mirrors `casm.vis.api.enum`: the supercells an enumeration holds
// configurations in, and the configurations of one of them. Nothing here
// describes *geometry* -- which unit cells a supercell holds, where its sites
// sit, and which periodic images close it are the prim routes' answers, and a
// configuration adds only an occupation on top of them. So this module pairs
// with `primGeometry.ts` rather than replacing it, and the enumerations viewer
// draws on the same geometry the prim viewer does.

import axios from "axios";

import {getApiServerUrl} from "../functions";
import type {TransformationMatrix} from "./primGeometry.ts";

// Which of an enumeration's two collections to read.
//
// The names the Bokeh enumeration view gives them are "configuration_set" and
// "configuration_list"; the route takes the short forms.
export type EnumSource = "set" | "list";

export const ENUM_SOURCE_LABELS: Record<EnumSource, string> = {
  set: "Configuration set",
  list: "Configuration list",
};

// The same names, to be read inside a sentence rather than on a control.
//
// An enumeration holds either collection or neither, and saying which one is
// missing is the whole of what makes that message useful -- "no configuration
// list exists for enum-1" sends the reader to the other option, where "no
// configurations" would leave them looking for the fault.
export const ENUM_SOURCE_PHRASES: Record<EnumSource, string> = {
  set: "configuration set",
  list: "configuration list",
};

// One supercell of an enumeration, and how much of it there is.
export interface EnumSupercellInfo {
  // CASM's name for the supercell, "SCEL4_1_2_2_0_0_0". With a configuration
  // id after a slash it is a configuration's name.
  supercell_name: string;

  // The transformation matrix T, by its rows -- the same T the prim routes
  // take as a query parameter, so it goes straight to `fetchSupercell`.
  transformation_matrix_to_super: number[][];

  // The number of prim unit cells, `abs(det(T))`.
  n_unitcells: number;

  // How many sites a configuration in this supercell has an occupant for,
  // which is the length of every `occupation` under it.
  n_sites: number;

  // How many configurations the enumeration holds here. Read before asking for
  // them, so the viewer knows whether the listing will page.
  n_configurations: number;
}

export interface EnumSupercellsData {
  proj_id: string;
  enum_id: string;
  source: EnumSource;

  // Over all supercells.
  n_configurations: number;

  // Ordered by volume and then by name -- smallest cell first, which is the
  // order an enumeration is read in and not the order the names sort in
  // ("SCEL10_..." sorts before "SCEL2_...").
  supercells: EnumSupercellInfo[];
}

export async function fetchEnumSupercells(
  proj_id: string,
  enum_id: string,
  source: EnumSource = "set",
): Promise<EnumSupercellsData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/enum/${enum_id}/supercells/`,
    {params: {source}},
  );
  return response.data as EnumSupercellsData;
}

// One configuration: which occupant sits on each site of its supercell.
export interface ConfigurationInfo {
  // The configuration's id within its supercell, "3". CASM writes these as
  // decimal integers and orders them numerically, which is not how they sort
  // as strings.
  configuration_id: string;

  // The index, into each site's own `occ_dof`, of the occupant on it.
  //
  // One entry per site of the supercell, in CASM's own **linear site index**
  // order and unrearranged -- this is
  // `libcasm.configuration.Configuration.occupation` as it comes. That order
  // is **sublattice-major**: entry `b * n_unitcells + c` is basis site `b` of
  // unit cell `c`, where `c` indexes `SupercellData.lattice_points`.
  //
  // It is the same order `makeDrawnSites` walks the block in, and the same one
  // `SupercellData.site_lattice_points` comes in. Everything per-site follows
  // CASM.
  //
  // That does not make the walk's position an index into this. The block may
  // repeat the configuration's cell and it carries periodic images, so a drawn
  // sphere is addressed by `(sublattice, lattice point)` and its entry found by
  // carrying that point back inside -- see `configurationDrawing.ts`, which is
  // the one place that does it.
  //
  // The value is an index and not a name: site `b` allows the occupants
  // `PrimSiteInfo.occ_dof[b]`, and this picks one of them. Two sites with the
  // same value need not hold the same occupant.
  occupation: number[];

  // The supercell this configuration is in, and its matrix -- present only in
  // a flat listing, where the rows are not all of one cell. A listing asked
  // for by supercell says both once, on the response.
  supercell_name?: string | null;
  transformation_matrix_to_super?: number[][] | null;
}

export interface EnumConfigurationsData {
  proj_id: string;
  enum_id: string;
  source: EnumSource;

  // The supercell asked about, or null for a flat listing whose rows each
  // name their own.
  supercell_name: string | null;
  transformation_matrix_to_super: number[][] | null;

  // How many configurations the listing holds, which is what `offset` and
  // `limit` page through -- not the number returned.
  total: number;
  offset: number;
  limit: number;

  configurations: ConfigurationInfo[];
}

// A window onto an enumeration's configurations.
//
// Naming a supercell gives that supercell's configurations, which is the unit
// a *set* is read in because it is the unit stepping happens within: with one
// supercell's configurations in hand, moving to the next costs no request at
// all. The largest supercell of the largest enumeration this was built against
// is 4,200 configurations and about 300 KB.
//
// Passing null asks instead for the whole collection in its own order, each
// row naming the cell it is in. That is how a configuration *list* is read: it
// is a sequence and not a set grouped by supercell, and the order it was
// written in is meaningful -- the same configuration can appear in several
// supercells, symmetrically equivalent, and only its position relates them.
//
// Either way `offset` and `limit` page, and `total` says when they are needed.
export async function fetchEnumConfigurations(
  proj_id: string,
  enum_id: string,
  supercell_name: string | null,
  source: EnumSource = "set",
  offset?: number,
  limit?: number,
): Promise<EnumConfigurationsData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/enum/${enum_id}/configurations/`,
    {
      params: {
        // Omitted rather than sent empty: the route reads its absence as the
        // request for a flat listing.
        ...(supercell_name === null ? {} : {supercell_name}),
        source,
        offset,
        limit,
      },
    },
  );
  return response.data as EnumConfigurationsData;
}

// The transformation matrix as `TransformationMatrix`, which is what the prim
// routes take.
//
// The payload types it as a plain nested list, since that is what JSON gives;
// this is the assertion that it is three rows of three, made in one place
// rather than at every call.
export function asTransformationMatrix(T: number[][]): TransformationMatrix {
  return [
    [T[0][0], T[0][1], T[0][2]],
    [T[1][0], T[1][1], T[1][2]],
    [T[2][0], T[2][1], T[2][2]],
  ];
}

// A configuration's full name, "SCEL4_1_2_2_0_0_0/3".
export function configurationName(
  supercell_name: string,
  configuration_id: string,
): string {
  return `${supercell_name}/${configuration_id}`;
}

// The volume a supercell name states, read off the name itself.
//
// "SCEL4_1_2_2_0_0_0" is four prim cells. The number is also `n_unitcells` in
// the payload; this is for the places that have a name and nothing else.
export function volumeFromSupercellName(name: string): number | null {
  const match = /^SCEL(\d+)_/.exec(name);
  return match === null ? null : Number(match[1]);
}

// --- A configuration's own symmetry ---

// One orbit of symmetrically equivalent sites of a configuration, named.
//
// Not the prim's asymmetric unit, though it is named in the same form. An
// occupation breaks symmetry the prim has, so two sites the prim calls
// equivalent are generally not equivalent once occupants sit on them, and a
// site's own group is generally smaller than the prim site's.
export interface ConfigurationAsymmetricUnit {
  // "s1", "s2", ... -- the form the prim's asymmetric units are named in, so
  // the two viewers label a site the same way.
  name: string;

  // How many sites of the configuration are in this orbit.
  n_sites: number;

  // The order of the site symmetry group: how many operations of the
  // configuration's factor group leave a site of this orbit where it is.
  n_operations: number;

  pointgroup_international: string;
  pointgroup_schoenflies: string;
}

// The symmetry of one configuration, and of each of its sites.
//
// The operations are those of the *supercell's* factor group that leave the
// configuration invariant -- exactly the ones a drawing of that supercell can
// show. So the answer depends on the cell the configuration is written in: the
// same ordering in a redundant supercell reports lower symmetry, because the
// operations relating the copies are not operations of the smaller cell's own
// factor group. `is_primitive` is what says that is happening.
export interface ConfigurationSymmetryData {
  proj_id: string;
  enum_id: string;
  source: EnumSource;

  // What this answers for, echoed back, and checked before the answer is shown
  // against a drawing. A matrix alone does not name a configuration -- every
  // configuration of one supercell shares it -- so all of these are checked
  // and not only the matrix.
  supercell_name: string;
  configuration_id: string;
  transformation_matrix_to_super: number[][];

  n_sites: number;

  // The order of the configuration's own factor group.
  n_factor_group_operations: number;

  // Which asymmetric unit each site is in, indexing `asymmetric_units`.
  //
  // One entry per site, in CASM's **linear site index** order -- entry
  // `b * n_unitcells + c` -- which is the order `ConfigurationInfo.occupation`
  // is in, so the two are read against each other with no rearrangement.
  //
  // Per *site*, which is the whole reason this route exists: two sites of one
  // sublattice holding one occupant can be in different orbits, so no answer
  // indexed by sublattice can carry it.
  asymmetric_unit_index: number[];

  asymmetric_units: ConfigurationAsymmetricUnit[];

  // Whether the ordering actually repeats with the cell it is written in.
  // False means the symmetry above is lower than the ordering's own, for no
  // reason but the cell it was written in.
  is_primitive: boolean;

  // The cell the ordering repeats with, as its rows. Equal to
  // `transformation_matrix_to_super` when the configuration is primitive.
  primitive_transformation_matrix_to_super: number[][];
}

// The symmetry of one configuration.
//
// Asked for one configuration at a time, and deliberately not part of the
// listing: a listing can hold thousands of configurations and this costs real
// work per configuration, where an occupation costs none.
//
// `supercell_name` is omitted for a configuration of a flat listing, which is
// how a *list* is read -- there a configuration is named by its position
// alone. It is required for a *set*, where an id only names a configuration
// within its supercell.
//
// The route refuses a configuration above its own site bound with a 422:
// finding a configuration's factor group is quadratic in the cell, and past
// that bound it takes longer than a viewer can wait. That is an ordinary
// answer for a large cell and not a fault -- the drawing is unaffected, and
// only the symmetry is missing.
export async function fetchConfigurationSymmetry(
  proj_id: string,
  enum_id: string,
  configuration_id: string,
  supercell_name: string | null,
  source: EnumSource = "set",
): Promise<ConfigurationSymmetryData> {
  const apiServerUrl: string = await getApiServerUrl();
  const response = await axios.get(
    `${apiServerUrl}/casm/project/${proj_id}/enum/${enum_id}/configuration/symmetry/`,
    {
      params: {
        configuration_id,
        // Omitted rather than sent empty, as the configurations route does:
        // its absence is what asks for the flat listing.
        ...(supercell_name === null ? {} : {supercell_name}),
        source,
      },
    },
  );
  return response.data as ConfigurationSymmetryData;
}
