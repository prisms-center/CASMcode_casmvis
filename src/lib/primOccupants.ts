// What each occupant of a prim is made of, read off the prim's own JSON.
//
// A renderer that draws one marker per site draws an atomic occupant correctly
// and a molecular one wrongly: a CO on a site is two atoms half an Angstrom
// either side of it, not one sphere at it. What says where those atoms are is
// the `species` block of the prim JSON, which the browser already holds --
// `ProjectData.prim_str`, fetched with the project list -- so this is a parse
// and not a request.
//
// An atomic occupant is the case of one atom at no offset, so the expansion is
// the identity for every prim that has no molecules in it and needs no special
// case anywhere downstream.

import {adjustColor} from "./speciesColors.ts";

// One atom of an occupant, and where it sits within it.
export interface OccupantAtom {
  // The atom's chemical name, "C". What `PrimGeometryData.species` would be
  // keyed by, if it carried atoms -- see `atomColors`, which is what stands in
  // for that.
  name: string;

  // The atom's Cartesian offset from the site the occupant is on, in
  // Angstroms. All zeros for an atomic occupant, whose one atom is the site.
  coordinate_cart: number[];
}

// One occupant of the prim, and the atoms it is drawn as.
export interface PrimOccupant {
  // The occupant's own name, as `occ_dof` lists it: "CO.x", and "Mg" where
  // those coincide.
  name: string;

  // The occupant's chemical name, "CO". Occupants that differ only in
  // orientation share it, and it is what `PrimGeometryData.species` is keyed
  // by.
  chemical_name: string;

  // Whether the occupant is a single atom sitting at the site.
  is_atomic: boolean;

  // The atoms it is made of. Always at least one.
  atoms: OccupantAtom[];
}

// Whether a prim JSON `coordinate_mode` means fractional coordinates.
//
// CASM accepts the mode abbreviated and in any case -- "Fractional", "Frac",
// "Direct", "Cartesian", "Cart" -- and reads only the first letter, so this
// does too. Anything unrecognized is taken as fractional, which is what CASM's
// own prims are written in.
function isFractional(mode: unknown): boolean {
  const first = String(mode ?? "F").trim().charAt(0).toLowerCase();
  return first !== "c";
}

// A coordinate from the prim JSON, in Angstroms.
//
// `latticeVectors` are the rows of `PrimGeometryData.lattice_vectors` -- a, b,
// c each in Cartesian coordinates -- so a fractional coordinate is the sum of
// those vectors weighted by its components.
function toCartesian(
  coordinate: number[],
  latticeVectors: number[][],
  fractional: boolean,
): number[] {
  if (!fractional) {
    return [0, 1, 2].map((d) => Number(coordinate[d] ?? 0));
  }
  const [a, b, c] = latticeVectors;
  const [x, y, z] = [0, 1, 2].map((d) => Number(coordinate[d] ?? 0));
  return [0, 1, 2].map((d) => x * a[d] + y * b[d] + z * c[d]);
}

// Every occupant a prim allows, by the name `occ_dof` uses.
//
// `primStr` is the prim as JSON, exactly as `ProjectData.prim_str` carries it.
// `occupantNames` are the occupants to describe -- the union of every site's
// `occ_dof` -- so that an occupant the `species` block does not mention still
// gets an entry.
//
// The `species` block is optional and usually absent: it is there to say what
// an occupant is when the name alone does not, which is exactly the molecular
// and the labelled cases. An occupant with no entry is one atom of its own
// name at the site, which is what "Mg" means.
export function parsePrimOccupants(
  primStr: string,
  occupantNames: string[],
  latticeVectors: number[][],
): Record<string, PrimOccupant> {
  let data: any = {};
  try {
    data = JSON.parse(primStr);
  } catch {
    // A prim that will not parse is one this cannot describe. Every occupant
    // falls back to being an atom of its own name, which is right for every
    // prim that has no `species` block anyway.
    data = {};
  }

  const fractional = isFractional(data?.coordinate_mode);
  const species = (data?.species ?? {}) as Record<string, any>;

  const occupants: Record<string, PrimOccupant> = {};
  for (const name of occupantNames) {
    const entry = species[name];
    const atoms = Array.isArray(entry?.atoms) ? entry.atoms : null;

    if (atoms === null || atoms.length === 0) {
      // No entry, or an entry that names the occupant without breaking it
      // into atoms: one atom, at the site.
      occupants[name] = {
        name,
        chemical_name: String(entry?.name ?? name),
        is_atomic: true,
        atoms: [{name: String(entry?.name ?? name), coordinate_cart: [0, 0, 0]}],
      };
      continue;
    }

    const parsed: OccupantAtom[] = atoms.map((atom: any) => ({
      name: String(atom?.name ?? name),
      coordinate_cart: toCartesian(
        Array.isArray(atom?.coordinate) ? atom.coordinate : [0, 0, 0],
        latticeVectors,
        fractional,
      ),
    }));

    occupants[name] = {
      name,
      chemical_name: String(entry?.name ?? name),
      // One atom sitting at the site is atomic however it was written: a
      // `species` entry exists to carry a property or a label as often as to
      // carry a shape.
      is_atomic:
        parsed.length === 1 &&
        parsed[0].coordinate_cart.every((x) => Math.abs(x) < 1e-10),
      atoms: parsed,
    };
  }

  return occupants;
}

// The occupants allowed anywhere in a prim, in a stable order.
export function allOccupantNames(sites: {occ_dof: string[]}[]): string[] {
  const names: string[] = [];
  for (const site of sites) {
    for (const name of site.occ_dof) {
      if (!names.includes(name)) {
        names.push(name);
      }
    }
  }
  return names;
}

// How to draw one atom: the color and the radius it takes.
export interface AtomDrawParams {
  color: string;
  // Radius in Angstroms, as `siteRadius` gives it: half the nominal atomic
  // radius, converted from pm.
  radius: number;
}

// How far the shades of one occupant's color spread over its atoms. The same
// range `makeOccupantColors` spreads occupants of one species over, and for the
// same reason: wide enough to tell two apart, narrow enough that both still
// read as belonging together.
const ATOM_SHADE_RANGE = 0.35;

// How to draw each atom of each occupant, by atom name.
//
// `species` covers the *occupants'* chemical names, since that is what the
// server was asked for -- a prim whose only occupant is CO has an entry for CO
// and none for C or O. So an atom is drawn:
//
//   - as its own species, when the table has one. This is every atomic prim,
//     where the occupants' chemical names and the atom names are the same set,
//     so nothing about those prims changes.
//   - otherwise as a shade of the occupant it belongs to, spread over that
//     occupant's distinct atoms. The two atoms of a CO read as one molecule in
//     two shades rather than as two unrelated species, which is the same
//     convention `makeOccupantColors` uses for occupants sharing a species.
//
// The second case is a stand-in for draw parameters the server does not send.
// It keeps a molecular prim legible; it does not make C grey and O red.
export function makeAtomDrawParams(
  species: Record<string, {color: string; radius_pm: number}>,
  occupants: Record<string, PrimOccupant>,
  fallbackColor: string,
  fallbackRadiusPm: number,
): Record<string, AtomDrawParams> {
  const params: Record<string, AtomDrawParams> = {};

  const radiusOf = (name: string, occupant: PrimOccupant): number => {
    const own = species[name];
    if (own !== undefined) {
      return own.radius_pm / 200.0;
    }
    const parent = species[occupant.chemical_name];
    return (parent ? parent.radius_pm : fallbackRadiusPm) / 200.0;
  };

  for (const occupant of Object.values(occupants)) {
    // The distinct atom names of this occupant, in the order they appear, so
    // the shading is stable and a diatomic molecule is not two shades apart in
    // one orientation and one shade apart in another.
    const distinct: string[] = [];
    for (const atom of occupant.atoms) {
      if (!distinct.includes(atom.name)) {
        distinct.push(atom.name);
      }
    }

    distinct.forEach((name, i) => {
      // First writer wins: an atom name shared by two occupants is one
      // element, and drawing it two colors would say otherwise.
      if (params[name] !== undefined) {
        return;
      }

      const own = species[name];
      if (own !== undefined) {
        params[name] = {color: own.color, radius: radiusOf(name, occupant)};
        return;
      }

      const parent = species[occupant.chemical_name];
      const base = parent ? parent.color : fallbackColor;
      params[name] = {
        color:
          distinct.length === 1
            ? base
            : adjustColor(
                base,
                -ATOM_SHADE_RANGE +
                  (2.0 * ATOM_SHADE_RANGE * i) / (distinct.length - 1),
              ),
        radius: radiusOf(name, occupant),
      };
    });
  }

  return params;
}

// Whether an occupant is a vacancy.
//
// CASM writes one as "Va", and the name is the whole of what says so -- a
// vacancy has no atoms of its own to recognize it by. The check is on the
// chemical name as well as the occupant name so that a labelled vacancy
// ("Va1") is still one.
export function isVacancy(occupant: PrimOccupant | undefined): boolean {
  if (occupant === undefined) {
    return false;
  }
  const va = (name: string) => /^va(\d+)?$/i.test(name);
  return va(occupant.chemical_name) || va(occupant.name);
}
