// What a site can be colored or highlighted by.
//
// The attributes the Bokeh prim view offers, with the same labels, so the two
// views describe the prim the same way. Split out of `primGeometry.ts` for the
// reason `speciesColors.ts` is: this is pure, and the payload module it came
// from cannot be loaded outside a browser.

import type {PrimSiteInfo} from "./primGeometry.ts";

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

// Which of the attributes above answer with the *prim's* symmetry.
//
// These three describe the prim and only the prim. An occupation breaks
// symmetry the prim has, so on a configuration two sites in one asymmetric
// unit are generally not equivalent and a site's own group is generally
// smaller -- and a page showing a configuration must offer the
// configuration's own answers in their place, from
// `/enum/{id}/configuration/symmetry/`. See `configurationSymmetry.ts`.
//
// `default_occ` and `default_chemical_name` are deliberately not among them.
// They are the prim's default occupant on purpose: a configuration page
// offers them so a reader can pick out the sites that have flipped away from
// it, which is a question about the prim asked of a configuration.
const PRIM_SYMMETRY_ATTRIBUTE_KEYS = [
  "site_name",
  "pointgroup_international",
  "pointgroup_schoenflies",
];

export function isPrimSymmetryAttribute(key: string): boolean {
  return PRIM_SYMMETRY_ATTRIBUTE_KEYS.includes(key);
}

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

