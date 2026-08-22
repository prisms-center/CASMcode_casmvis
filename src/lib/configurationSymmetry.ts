// What a configuration can be highlighted and labelled by, once its own
// symmetry is in hand.
//
// The prim answers three of `siteAttributes.ts`'s questions about a *different
// crystal*. A configuration puts occupants on the sites and so breaks symmetry
// the prim has: two sites the prim calls equivalent generally are not, and a
// site's own group is generally smaller. So `site_name` and the two site point
// groups are dropped on a configuration page and these take their place, read
// off `/enum/{id}/configuration/symmetry/`.
//
// The other six prim attributes mean the same thing on a configuration as on
// the prim and are offered unchanged -- including `default_occ` and
// `default_chemical_name`, which are deliberately the *prim's* default
// occupant: they are what a reader picks out to see which sites have flipped
// away from it.
//
// Split from `enumGeometry.ts` for the reason `siteAttributes.ts` is split
// from `primGeometry.ts`: this is pure, `configurationDrawing.ts` needs it,
// and that module is kept loadable without axios so it can be tested on its
// own.

import type {
  ConfigurationAsymmetricUnit,
  ConfigurationSymmetryData,
} from "./enumGeometry.ts";
import type {PrimSiteAttribute} from "./siteAttributes.ts";
import {SITE_ATTRIBUTES, isPrimSymmetryAttribute} from "./siteAttributes.ts";

// Which field of an asymmetric unit answers a highlight.
export type ConfigurationSymmetryField =
  | "name"
  | "pointgroup_international"
  | "pointgroup_schoenflies";

export interface ConfigurationSymmetryAttribute {
  // What the Highlight select carries. Prefixed so it cannot collide with a
  // prim attribute's key in the one select that holds both kinds -- two of
  // these name the same *question* the prim answers and would otherwise carry
  // the same string.
  key: string;

  label: string;

  // The field of `ConfigurationAsymmetricUnit` that answers it.
  field: ConfigurationSymmetryField;
}

// The three questions the configuration answers for itself.
//
// Same order and same labels as the prim's, so the same question reads the
// same way on both pages. They do not mean the same thing, and that is the
// point: on this page the answer is the configuration's.
export const CONFIGURATION_SYMMETRY_ATTRIBUTES: ConfigurationSymmetryAttribute[] =
  [
    {key: "config.site_name", label: "Equivalent sites", field: "name"},
    {
      key: "config.pointgroup_international",
      label: "Site symmetry (International)",
      field: "pointgroup_international",
    },
    {
      key: "config.pointgroup_schoenflies",
      label: "Site symmetry (Schoenflies)",
      field: "pointgroup_schoenflies",
    },
  ];

// The prim's site attributes that still mean what they say on a configuration.
export const CONFIGURATION_PRIM_ATTRIBUTES: PrimSiteAttribute[] =
  SITE_ATTRIBUTES.filter((attribute) => !isPrimSymmetryAttribute(attribute.key));

export function getConfigurationSymmetryAttribute(
  key: string,
): ConfigurationSymmetryAttribute | null {
  return (
    CONFIGURATION_SYMMETRY_ATTRIBUTES.find(
      (attribute) => attribute.key === key,
    ) ?? null
  );
}

// The values of one of them over a configuration's orbits, in menu order.
//
// Over the *orbits* rather than over the sites: an orbit's name appears once
// however many sites are in it, and CASM lists the orbits in an order worth
// keeping -- `s1` before `s2`. Point group names are deduplicated, since
// different orbits commonly have the same one.
export function configurationSymmetryValues(
  symmetry: ConfigurationSymmetryData | null,
  attribute: ConfigurationSymmetryAttribute,
): string[] {
  if (symmetry === null) {
    return [];
  }
  const values: string[] = [];
  for (const unit of symmetry.asymmetric_units) {
    const value = unit[attribute.field];
    if (!values.includes(value)) {
      values.push(value);
    }
  }
  return values;
}

// The orbit one site of a configuration is in, by its linear site index.
//
// Null for an index the answer does not cover, which is the same thing the
// drawing does with a site whose lattice point does not land in the
// configuration's cell: nothing claimed rather than a neighbour's answer.
export function asymmetricUnitAt(
  symmetry: ConfigurationSymmetryData,
  index: number,
): ConfigurationAsymmetricUnit | null {
  const unit = symmetry.asymmetric_unit_index[index];
  return unit === undefined
    ? null
    : (symmetry.asymmetric_units[unit] ?? null);
}

// What a symmetry answer says it answers for.
//
// The five fields together name one configuration; no subset of them does.
// `proj_id`, `enum_id` and `source` say which collection, and the pair
// (`supercell_name`, `configuration_id`) picks a configuration out of it --
// a set numbers its configurations from zero within each supercell, so an id
// alone names one in every cell at once.
export interface ConfigurationAsk {
  proj_id: string;
  enum_id: string;
  source: string;
  supercell_name: string;
  configuration_id: string;
  transformation_matrix_to_super: number[][] | null;
}

// Whether a symmetry answer belongs to the configuration on screen.
//
// The matched-pair rule, applied to the third thing that arrives on its own.
// The occupation and the block are already checked against each other this
// way, and for the same reason: a symmetry answer paired with the wrong
// configuration does not look like a delay, it looks like an answer -- rings
// around sites that have no such symmetry, and a hover card naming an orbit
// the site is not in. Neither says anything is wrong.
//
// The matrix is checked as well as the names, though the names already decide
// it, because it is what pairs this answer with the *geometry* that was drawn:
// the drawing checks the same matrix, so all three agree or none is shown.
export function symmetryAnswers(
  symmetry: ConfigurationSymmetryData | null,
  ask: ConfigurationAsk,
): boolean {
  if (symmetry === null || ask.transformation_matrix_to_super === null) {
    return false;
  }
  if (
    symmetry.proj_id !== ask.proj_id ||
    symmetry.enum_id !== ask.enum_id ||
    symmetry.source !== ask.source ||
    symmetry.supercell_name !== ask.supercell_name ||
    symmetry.configuration_id !== ask.configuration_id
  ) {
    return false;
  }
  const asked = ask.transformation_matrix_to_super;
  return symmetry.transformation_matrix_to_super.every((row, i) =>
    row.every((x, j) => x === asked[i][j]),
  );
}
