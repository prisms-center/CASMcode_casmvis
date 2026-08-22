// Which occupants a drawing actually puts on screen, as the legend's rows.
//
// The legend names what is drawn and nothing else -- see the legend decision
// in `Prim_viewer_design.md`. That rule is the whole reason this module
// exists: what a prim *allows* is on every site's `occ_dof` and needs no
// arithmetic at all, while what a drawing *shows* is a different set on each
// of the two viewers, and neither of them is the allowed one.
//
//   - the prim viewer draws each site as its first allowed occupant, so the
//     set is the default occupants of the basis and the rest of `occ_dof` is
//     never on screen. A binary prim draws one occupant and allows two.
//   - the enumerations viewer draws whatever the configuration puts on its
//     sites, which is a set that changes as configurations are stepped
//     through, and it draws a molecular occupant as its atoms rather than as
//     itself, so a marker there stands for an atom and not for the occupant.
//
// Kept clear of three.js and of the payload modules, as `drawnSites.ts` and
// `speciesColors.ts` are, so the set can be tested without a browser: whether
// a row is present is exactly the kind of thing that is invisible on screen
// until someone notices the legend naming something that is not there.
//
// What draws the rows is `OccupantLegend.tsx`, which both viewers render.

import type {PrimGeometryData} from "./primGeometry.ts";
import type {PrimColorBy} from "./PrimStructureView.tsx";
import type {AtomDrawParams, PrimOccupant} from "./primOccupants.ts";
import {makeOccupantColors, siteSpeciesColor} from "./speciesColors.ts";

// One row of the legend: a marker, and what it stands for.
export interface LegendEntry {
  // Distinct per row, for react's list key. Not shown.
  key: string;

  // The marker's fill, as `PrimGeometryData.species` writes a color.
  color: string;

  // What the marker stands for, written as the drawing's own names for it.
  // Species names are proper names in the crystal and are kept as CASM writes
  // them; nothing else here is capitalized.
  name: string;
}

// The occupants drawn by a prim viewer, in the order the basis lists them.
//
// Every basis site is drawn once per cell, so as long as any cell is drawn at
// all the set is settled by the basis alone and the block does not enter it.
// A prim that draws no cells draws no occupants either, and the caller passes
// no geometry in that case.
//
// **A row is a marker, not an occupant.** Two occupants that share a marker
// share a row, because a legend is read backwards -- from a marker on screen
// to what it means -- and two identical dots against two different names
// claim a distinction the drawing does not make. `colorBy` is what decides
// which: with sites colored by chemical name, "Mg1" and "Mg2" are one marker
// and the row is named "Mg"; colored by occupant they are two.
//
// `asymmetric_unit` gets no rows at all. A marker there stands for an orbit
// and not for an occupant, so pairing occupant names with orbit colors would
// be a key to a drawing other than the one on screen. The prim viewer fixes
// `colorBy` and never reaches this, but the coloring picker is only shelved.
export function primLegendEntries(
  geometry: PrimGeometryData | null,
  colorBy: PrimColorBy,
): LegendEntry[] {
  if (geometry === null || colorBy === "asymmetric_unit") {
    return [];
  }

  // Only built for the coloring that uses it: the shades it spreads over the
  // occupants of one species are what tells "Mg1" from "Mg2", and the other
  // coloring deliberately does not tell them apart.
  const occupantColors =
    colorBy === "default_occ" ? makeOccupantColors(geometry) : null;

  const entries: LegendEntry[] = [];
  const seen = new Set<string>();
  for (const site of geometry.sites) {
    const name =
      colorBy === "default_occ"
        ? site.default_occ
        : site.default_chemical_name;
    if (seen.has(name)) {
      continue;
    }
    seen.add(name);
    entries.push({
      key: name,
      // The same fallback `baseColor` takes in the view, and for the same
      // reason: a species the prim does not list is drawn in the fallback
      // color there, so a legend naming any other color would be wrong about
      // the very marker it is explaining.
      color:
        occupantColors?.[site.default_occ] ?? siteSpeciesColor(geometry, site),
      name,
    });
  }
  return entries;
}

// The rows one occupant of a configuration contributes.
//
// An atomic occupant is one marker and takes its own name: "Mg", or "Mg1"
// where the prim labels it. A molecular one is not a marker at all -- it is
// drawn as its atoms, half an Angstrom either side of the site -- so it takes
// one row per atom, each named for the atom with the occupant it belongs to
// after it: `C — CO.x`. The em dash is the legend's own joint, the same one
// the lattice vector rows use for `a, b, c — prim`.
//
// Repeated atoms are one row: an O2 drawn as two O spheres is one marker and
// one thing to say about it.
export function occupantLegendEntries(
  occupant: PrimOccupant,
  atomParams: Record<string, AtomDrawParams>,
  fallbackColor: string,
): LegendEntry[] {
  const colorOf = (atom: string): string =>
    atomParams[atom]?.color ?? fallbackColor;

  if (occupant.is_atomic) {
    return [
      {
        key: occupant.name,
        color: colorOf(occupant.atoms[0].name),
        name: occupant.name,
      },
    ];
  }

  const entries: LegendEntry[] = [];
  const seen = new Set<string>();
  for (const atom of occupant.atoms) {
    if (seen.has(atom.name)) {
      continue;
    }
    seen.add(atom.name);
    entries.push({
      key: `${occupant.name} ${atom.name}`,
      color: colorOf(atom.name),
      name: `${atom.name} — ${occupant.name}`,
    });
  }
  return entries;
}

// The legend for a configuration: the occupants on its sites, expanded.
//
// `drawn` is the set that was found to draw something, which the caller
// collects while it walks the occupation -- an occupant that draws nothing is
// not a row, and a hidden vacancy is exactly that case.
//
// **The order is the prim's, not the configuration's.** Walking the
// occupation gives the order the occupants were first met in, which changes
// from one configuration to the next: stepping through an enumeration would
// then reorder the legend under the reader for no reason but which site
// happened to come first. The prim's own occupant order does not move while
// the prim does not, so a row stays where it was and only appears and
// disappears.
export function configurationLegendEntries(
  sites: {occ_dof: string[]}[],
  occupants: Record<string, PrimOccupant>,
  drawn: ReadonlySet<string>,
  atomParams: Record<string, AtomDrawParams>,
  fallbackColor: string,
): LegendEntry[] {
  const entries: LegendEntry[] = [];
  const seen = new Set<string>();
  for (const site of sites) {
    for (const name of site.occ_dof) {
      if (seen.has(name) || !drawn.has(name)) {
        continue;
      }
      seen.add(name);
      const occupant = occupants[name];
      if (occupant === undefined) {
        continue;
      }
      entries.push(
        ...occupantLegendEntries(occupant, atomParams, fallbackColor),
      );
    }
  }
  return entries;
}
