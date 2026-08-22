// What a configuration draws, as the view's draw table and site expansion.
//
// This is the whole of the difference between drawing a prim and drawing a
// configuration. The prim draws each site as its first allowed occupant, which
// is a property of the sublattice, so the view's draw table is indexed by
// sublattice and one entry serves every cell. A configuration puts a different
// occupant on the same sublattice in different cells, and a molecular occupant
// puts more than one atom on a site, so neither the color nor the number of
// spheres follows from the sublattice alone.
//
// What is built here is the pair `PrimStructureView` takes for that case: a
// table of draw parameters, and a function saying which entries a given site
// draws. The geometry either side -- which cells are drawn, where their sites
// sit, which images close them -- is the prim routes' answer, unchanged, and
// is what makes the two viewers share a drawing.
//
// Kept clear of three.js and of the payload modules so it can be tested on its
// own, as `drawnSites.ts` is: the index arithmetic here is easy to get wrong in
// ways that only show as a wrong color on screen.

import type {PrimGeometryData} from "./primGeometry.ts";
import type {PrimSiteAttribute} from "./siteAttributes.ts";
import {siteAttributeMatches} from "./siteAttributes.ts";
import type {DrawEntry} from "./PrimStructureView.tsx";
import type {SiteExpansion, SiteSphere} from "./drawnSites.ts";
import type {AtomDrawParams, PrimOccupant} from "./primOccupants.ts";
import {isVacancy} from "./primOccupants.ts";

// What is picked out in the drawing.
//
// Three rules, because a configuration gives two that the prim cannot: which
// occupant is on a site, and which species that occupant is. The site
// attributes the prim highlights by are still meaningful and are the third.
export type ConfigurationHighlight =
  | {kind: "site"; attribute: PrimSiteAttribute; value: string}
  | {kind: "occupant"; value: string}
  | {kind: "chemical"; value: string}
  | null;

// The draw table and the expansion that indexes it.
export interface ConfigurationDrawing {
  table: DrawEntry[];
  expansion: SiteExpansion;

  // The occupants that actually appear in the drawing, in prim occupant order.
  // The legend lists these and not everything the prim allows -- see the
  // legend decision in `Prim_viewer_design.md`.
  drawnOccupants: string[];

  // How many sites the highlight picks out, over the whole configuration
  // rather than over the block drawn. Null when nothing is highlighted.
  //
  // The view reports what is on screen, which is the number the chip carries;
  // this is the same question asked of the configuration itself, and the two
  // agree whenever the whole configuration is drawn.
  highlighted: number | null;
}

// The inverse of a 3x3 integer matrix, as floating point.
//
// Used to ask which unit cell of the supercell a lattice point belongs to, so
// the exactness that matters is only that the answer floors correctly, which a
// determinant of a few is nowhere near losing.
function invert3x3(m: number[][]): number[][] | null {
  const det =
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  if (det === 0) {
    return null;
  }
  const c = (i: number, j: number) => {
    const r = [0, 1, 2].filter((x) => x !== i);
    const s = [0, 1, 2].filter((x) => x !== j);
    const minor =
      m[r[0]][s[0]] * m[r[1]][s[1]] - m[r[0]][s[1]] * m[r[1]][s[0]];
    return ((i + j) % 2 === 0 ? 1 : -1) * minor;
  };
  // The adjugate is the transpose of the cofactors.
  return [0, 1, 2].map((i) => [0, 1, 2].map((j) => c(j, i) / det));
}

// Which unit cell of a supercell a lattice point belongs to.
//
// A periodic image sits at a lattice point outside the supercell's own set,
// and its occupant is the occupant of the site it is an image of -- so the
// point has to be brought back inside before the occupation can be read. `u`
// is carried back by whole superlattice translations: `f = T^-1 u` says how
// many, and `u - T floor(f)` is where it lands.
//
// Returns the position of that cell in `latticePoints`, which is the order the
// occupation is indexed in, or null if it is not among them -- which should
// not happen, and draws nothing rather than drawing the wrong occupant.
function makeCellIndex(
  latticePoints: number[][],
  T: number[][],
): (u: number[]) => number | null {
  const index = new Map<string, number>();
  latticePoints.forEach((p, i) => {
    index.set(`${p[0]},${p[1]},${p[2]}`, i);
  });

  const Tinv = invert3x3(T);

  return (u: number[]) => {
    const direct = index.get(`${u[0]},${u[1]},${u[2]}`);
    if (direct !== undefined) {
      return direct;
    }
    if (Tinv === null) {
      return null;
    }
    // `S = P T` with `P` the prim lattice *column* vector matrix, so the
    // superlattice vectors are the **columns** of `T` in prim coordinates --
    // not its rows, though the payload writes the matrix out row by row. A
    // lattice point is therefore `u = T n` for `n` the superlattice
    // coordinates, and carrying it back inside is `u - T floor(T^-1 u)`.
    //
    // The transpose is the mistake to make here and it hides well: it agrees
    // for every diagonal matrix, so a 2x1x1 and a 2x2x2 both come out right
    // and only a sheared cell shows it. What it looked like was two sites of
    // eight quietly drawing nothing.
    const n = [0, 1, 2].map((a) =>
      Math.floor(
        [0, 1, 2].reduce((sum, b) => sum + Tinv[a][b] * u[b], 0) + 1e-9,
      ),
    );
    const wrapped = [0, 1, 2].map((b) =>
      Math.round(u[b] - [0, 1, 2].reduce((sum, a) => sum + T[b][a] * n[a], 0)),
    );
    return index.get(`${wrapped[0]},${wrapped[1]},${wrapped[2]}`) ?? null;
  };
}

// Whether a site holding `occupant` is picked out.
function matchesHighlight(
  highlight: ConfigurationHighlight,
  site: PrimGeometryData["sites"][number],
  occupant: PrimOccupant | undefined,
): boolean {
  if (highlight === null || occupant === undefined) {
    return false;
  }
  switch (highlight.kind) {
    case "site":
      return siteAttributeMatches(site, highlight.attribute, highlight.value);
    case "occupant":
      return occupant.name === highlight.value;
    case "chemical":
      return occupant.chemical_name === highlight.value;
  }
}

export interface ConfigurationDrawingInput {
  geometry: PrimGeometryData;

  // Every occupant the prim allows, from `parsePrimOccupants`.
  occupants: Record<string, PrimOccupant>;

  // How to draw each atom, from `makeAtomDrawParams`.
  atomParams: Record<string, AtomDrawParams>;

  // The configuration: one occupant index per site of the supercell, in CASM's
  // own linear site index order, which is sublattice-major -- entry
  // `b * n_unitcells + c`. Not the order the drawn sites come in; see
  // `occupantIndexAt`, which is the one place that converts.
  occupation: number[];

  // The unit cells of the *configuration's own* cell, from
  // `/prim/supercell/?T=T_config`, and that cell's transformation matrix.
  //
  // These are what the occupation is indexed against, and they are not the
  // block's: the block is the configuration's cell repeated, so a site of the
  // block belongs to whichever cell of the *configuration* it is a copy of.
  // Every lattice point is carried back into these before its occupant is
  // read, which is the one piece of arithmetic that makes a repetition and a
  // periodic image the same question -- both are a point outside the
  // configuration's cell that has to be brought inside it.
  configLatticePoints: number[][];
  configTransformation: number[][];

  // Whether a vacancy is drawn. Hidden, its site draws no sphere at all.
  showVacancies: boolean;

  highlight: ConfigurationHighlight;

  fallbackColor: string;
  fallbackRadius: number;
}

// Build the draw table and the site expansion for one configuration.
//
// The table is indexed by the triple (sublattice, allowed-occupant, atom),
// which is small -- two sublattices of two occupants of one atom each, for a
// binary prim -- and covers every rule there is to draw or highlight by. It is
// built once per configuration and the per-atom loops then do no lookups at
// all beyond an array index, which is what keeps a block of a hundred thousand
// atoms drawable.
export function makeConfigurationDrawing(
  input: ConfigurationDrawingInput,
): ConfigurationDrawing {
  const {
    geometry,
    occupants,
    atomParams,
    occupation,
    configLatticePoints,
    configTransformation,
    showVacancies,
    highlight,
    fallbackColor,
    fallbackRadius,
  } = input;

  const table: DrawEntry[] = [];
  // `slot[b][k]` is where sublattice `b` holding its `k`th allowed occupant
  // starts in the table, and null when that occupant draws nothing.
  const slot: (number | null)[][] = [];
  // The spheres each of those draws, prebuilt: the offsets and the table
  // entries never change while the configuration does not.
  const spheres: (SiteSphere[] | null)[][] = [];

  const drawnOccupants: string[] = [];

  geometry.sites.forEach((site, b) => {
    slot[b] = [];
    spheres[b] = [];

    site.occ_dof.forEach((name, k) => {
      const occupant = occupants[name];
      if (occupant === undefined || (!showVacancies && isVacancy(occupant))) {
        slot[b][k] = null;
        spheres[b][k] = null;
        return;
      }

      const isHighlighted = matchesHighlight(highlight, site, occupant);
      const start = table.length;
      const built: SiteSphere[] = occupant.atoms.map((atom, a) => {
        const params = atomParams[atom.name];
        table.push({
          color: params ? params.color : fallbackColor,
          radius: params ? params.radius : fallbackRadius,
          isHighlighted,
        });
        return {
          drawIndex: start + a,
          offset_cart: atom.coordinate_cart,
          occupant: occupant.name,
          atom: atom.name,
        };
      });

      slot[b][k] = start;
      spheres[b][k] = built;
    });
  });

  const cellIndexOf = makeCellIndex(configLatticePoints, configTransformation);
  const n_unitcells = configLatticePoints.length;

  // Which occupant sits on a site.
  //
  // Always through the cell, never through the position in the block. The
  // block is the configuration's cell repeated, so the block's own index runs
  // past the end of the occupation as soon as the repetition is more than one
  // -- and a site in the second copy is not a site the configuration has an
  // entry for, it is a copy of one that does. Carrying the lattice point back
  // into the configuration's cell answers for a repeat and for a periodic
  // image alike, and `makeCellIndex` returns immediately for a point already
  // inside, which is every site when there is no repetition.
  //
  // The occupation is indexed **sublattice-major**: entry `b * n_unitcells + c`
  // is sublattice `b` of cell `c`, which is CASM's own linear site index and
  // what `libcasm.configuration.Configuration.occupation` is ordered by. The
  // drawn sites are in that order too, so the arithmetic below is the same one
  // CASM would do.
  //
  // It still has to be done. The block is not the supercell: it may repeat the
  // configuration's cell, and it carries periodic images belonging to no cell
  // of it -- so `c` is found by carrying the lattice point back inside rather
  // than by counting drawn spheres, and counting would run off the end of the
  // occupation the moment the repetition is more than one.
  const occupantIndexAt = (sublattice: number, cell: number[]): number | null => {
    const c = cellIndexOf(cell);
    if (c === null) {
      return null;
    }
    const value = occupation[sublattice * n_unitcells + c];
    return value === undefined ? null : value;
  };

  const expansion: SiteExpansion = (sublattice, cell) => {
    const k = occupantIndexAt(sublattice, cell);
    if (k === null) {
      return [];
    }
    return spheres[sublattice]?.[k] ?? [];
  };

  // Which occupants appear, and how many sites the highlight picks out, over
  // the configuration as a whole.
  let highlighted = highlight === null ? null : 0;
  const seen = new Set<string>();
  for (let index = 0; index < occupation.length; index++) {
    // Sublattice-major, as `occupantIndexAt` explains: the sublattice is the
    // quotient, not the remainder.
    const b = Math.floor(index / n_unitcells);
    const site = geometry.sites[b];
    if (site === undefined) {
      continue;
    }
    const name = site.occ_dof[occupation[index]];
    if (name === undefined) {
      continue;
    }
    if (!seen.has(name)) {
      seen.add(name);
      drawnOccupants.push(name);
    }
    if (highlighted !== null && matchesHighlight(highlight, site, occupants[name])) {
      highlighted += 1;
    }
  }

  return {table, expansion, drawnOccupants, highlighted};
}
