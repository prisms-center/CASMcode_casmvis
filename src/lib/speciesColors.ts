// How a species is drawn: its color and the size of its marker.
//
// Split out of `primGeometry.ts` so that it depends on types alone and can be
// loaded by the test runner, which the payload module cannot be -- that one
// pulls in axios and the server URL. The same split `drawnSites.ts` and
// `primViewChips.ts` already follow.

import type {PrimGeometryData, PrimSiteInfo} from "./primGeometry.ts";

// Radius to draw a site at, in Angstroms.
//
// `radius_pm / 200` is what the Bokeh view draws -- half the nominal atomic
// radius, converted from pm -- so at a marker scale of 1 a species is the same
// size in either renderer. A species the prim does not list falls back to a
// middling radius rather than vanishing.
export const FALLBACK_RADIUS_PM = 175.0;
export const FALLBACK_COLOR = "#b0b0b0";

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

