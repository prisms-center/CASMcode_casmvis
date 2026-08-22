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
import type {ConfigurationSymmetryData} from "./enumGeometry.ts";
import type {ConfigurationSymmetryField} from "./configurationSymmetry.ts";
import {asymmetricUnitAt} from "./configurationSymmetry.ts";
import type {DrawEntry, SiteSymmetryAt} from "./PrimStructureView.tsx";
import type {SiteExpansion, SiteSphere} from "./drawnSites.ts";
import type {AtomDrawParams, PrimOccupant} from "./primOccupants.ts";
import {isVacancy} from "./primOccupants.ts";
import type {LegendEntry} from "./drawnOccupants.ts";
import {configurationLegendEntries} from "./drawnOccupants.ts";

// What is picked out in the drawing.
//
// Four rules, because a configuration gives three the prim cannot: which
// occupant is on a site, which species that occupant is, and the
// configuration's *own* symmetry -- its asymmetric units and its site point
// groups, which are not the prim's. The prim's remaining site attributes are
// still meaningful and are the fourth.
//
// Only the last kind varies within a sublattice, and that is what shapes this
// module: a rule answered by `(sublattice, allowed occupant)` can be settled
// once for the draw table, and a rule answered per *site* cannot.
export type ConfigurationHighlight =
  | {kind: "site"; attribute: PrimSiteAttribute; value: string}
  | {kind: "occupant"; value: string}
  | {kind: "chemical"; value: string}
  | {kind: "symmetry"; field: ConfigurationSymmetryField; value: string}
  | null;

// Whether a highlight is one only the configuration's symmetry can answer.
//
// The page reads this to know whether a drawing without the symmetry in hand
// is worth showing: with a symmetry highlight chosen it is not, since a
// configuration whose rings are all missing reads as "no site has this
// symmetry" rather than as "not yet".
export function highlightNeedsSymmetry(
  highlight: ConfigurationHighlight,
): boolean {
  return highlight !== null && highlight.kind === "symmetry";
}

// The draw table and the expansion that indexes it.
export interface ConfigurationDrawing {
  table: DrawEntry[];
  expansion: SiteExpansion;

  // What the hover card says about a site's symmetry: the configuration's own
  // asymmetric unit and site point group, addressed the same way its occupant
  // is.
  //
  // Always a function, and null per site when the symmetry is not in hand --
  // never absent. A page drawing a configuration hands this to the view
  // whatever it holds, because the alternative the view falls back to is the
  // *prim's* answer, which is a claim about a different crystal.
  siteSymmetry: SiteSymmetryAt;

  // The legend's rows: what actually appears in the drawing, and nothing the
  // prim merely allows -- see the legend decision in `Prim_viewer_design.md`.
  //
  // A row per *marker* rather than per occupant, which is what makes this the
  // drawing's own answer and not a reading of the occupation. A molecular
  // occupant is drawn as its atoms and so is several markers; an occupant that
  // draws nothing -- a vacancy with vacancies hidden -- is none at all, and
  // the site it sits on is empty on screen with no row to say otherwise.
  //
  // Built here because this is the one place that knows both which occupants
  // the configuration puts on its sites and which of those the settings then
  // draw. The wording and the ordering are `drawnOccupants.ts`.
  legend: LegendEntry[];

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

// Whether one site of the configuration is picked out.
//
// Asked per site rather than per (sublattice, occupant), which the first three
// rules would allow: the fourth is the configuration's own symmetry, and two
// sites sharing a sublattice and an occupant can be in different orbits with
// different site symmetry. So this takes the site's linear index and the
// symmetry answer, and the caller runs it once over the configuration.
//
// A symmetry rule with no symmetry in hand matches nothing. That is not the
// wrong answer being drawn -- it is no answer -- and the page holds the last
// whole picture rather than showing it, exactly as it does for an occupation
// whose block has not arrived.
function matchesHighlight(
  highlight: ConfigurationHighlight,
  site: PrimGeometryData["sites"][number],
  occupant: PrimOccupant | undefined,
  symmetry: ConfigurationSymmetryData | null,
  index: number,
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
    case "symmetry": {
      if (symmetry === null) {
        return false;
      }
      const unit = asymmetricUnitAt(symmetry, index);
      return unit !== null && unit[highlight.field] === highlight.value;
    }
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
  // `siteIndexAt`, which is the one place that converts.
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

  // The configuration's own symmetry, or null while it is not in hand.
  //
  // Per site, in the same linear site index order as `occupation`, so the two
  // are read against each other with no rearrangement. It is a separate answer
  // from a separate request, and the caller has already checked it names this
  // configuration -- see `symmetryAnswers` -- because a symmetry read onto the
  // wrong configuration does not look like a delay, it looks like an answer.
  symmetry: ConfigurationSymmetryData | null;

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
// binary prim -- and covers every rule there is to *draw* by. It is built once
// per configuration and the per-atom loops then do no lookups at all beyond an
// array index, which is what keeps a block of a hundred thousand atoms
// drawable.
//
// What the table cannot carry is which sites are picked out, once the rule is
// the configuration's own symmetry: two sites sharing a sublattice and an
// occupant can be in different orbits, so one entry cannot answer for both.
// That is settled per site instead, in a pass over the configuration, and the
// table holds each triple twice -- once highlighted and once not -- for the
// expansion to choose between. Twice a handful is still a handful, and the
// per-atom loops are untouched.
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
    symmetry,
    showVacancies,
    highlight,
    fallbackColor,
    fallbackRadius,
  } = input;

  const table: DrawEntry[] = [];
  // The spheres a site of sublattice `b` holding its `k`th allowed occupant
  // draws, prebuilt: the offsets and the table entries never change while the
  // configuration does not. Null where that occupant draws nothing.
  //
  // Two of them, differing only in which table entries their spheres point at.
  // `picked` below says which a given site takes.
  const spheres: (SiteSphere[] | null)[][] = [];
  const spheresHighlighted: (SiteSphere[] | null)[][] = [];

  // One occupant's spheres, and the table entries they point at.
  const build = (occupant: PrimOccupant, isHighlighted: boolean) => {
    const start = table.length;
    return occupant.atoms.map((atom, a) => {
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
  };

  geometry.sites.forEach((site, b) => {
    spheres[b] = [];
    spheresHighlighted[b] = [];

    site.occ_dof.forEach((name, k) => {
      const occupant = occupants[name];
      if (occupant === undefined || (!showVacancies && isVacancy(occupant))) {
        spheres[b][k] = null;
        spheresHighlighted[b][k] = null;
        return;
      }

      spheres[b][k] = build(occupant, false);
      // Not built at all when nothing is highlighted, so the table stays the
      // size it was for the case that is on screen most of the time.
      spheresHighlighted[b][k] =
        highlight === null ? null : build(occupant, true);
    });
  });

  const cellIndexOf = makeCellIndex(configLatticePoints, configTransformation);
  const n_unitcells = configLatticePoints.length;

  // Which site of the configuration a site of the block is.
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
  // The result is **CASM's linear site index**: `b * n_unitcells + c` for
  // sublattice `b` of cell `c`, which is what
  // `libcasm.configuration.Configuration.occupation` is ordered by and what
  // the symmetry route's per-site arrays are ordered by too. So one conversion
  // serves both, and everything per-site is read the same way.
  //
  // It still has to be done. The block is not the supercell: it may repeat the
  // configuration's cell, and it carries periodic images belonging to no cell
  // of it -- so `c` is found by carrying the lattice point back inside rather
  // than by counting drawn spheres, and counting would run off the end of the
  // occupation the moment the repetition is more than one.
  const siteIndexAt = (sublattice: number, cell: number[]): number | null => {
    const c = cellIndexOf(cell);
    return c === null ? null : sublattice * n_unitcells + c;
  };

  // Which occupants appear, which sites the highlight picks out, and how many
  // of them there are -- all in one pass over the configuration.
  //
  // The picking and the counting are the same loop on purpose. They are two
  // readings of one question, and the chip above the drawing is read against
  // the rings on screen; computing them apart is how the two come to disagree.
  const picked = highlight === null ? null : new Uint8Array(occupation.length);
  let highlighted = 0;
  // The occupants found to draw something, which is what the legend is built
  // from. Every site of the configuration is drawn at least once -- the block
  // is that cell repeated, never a part of it -- so this pass sees the whole
  // of what is on screen.
  const drawn = new Set<string>();
  for (let index = 0; index < occupation.length; index++) {
    // Sublattice-major, as `siteIndexAt` explains: the sublattice is the
    // quotient, not the remainder.
    const b = Math.floor(index / n_unitcells);
    const site = geometry.sites[b];
    if (site === undefined) {
      continue;
    }
    const k = occupation[index];
    const name = site.occ_dof[k];
    if (name === undefined) {
      continue;
    }
    // Asked of the spheres rather than of the occupant, so that whatever
    // decides an occupant draws nothing decides its legend row too. A hidden
    // vacancy is on the site and off the screen, and a legend that named it
    // would be pointing at a marker nobody can find.
    if (spheres[b][k] !== null) {
      drawn.add(name);
    }
    if (
      picked !== null &&
      matchesHighlight(highlight, site, occupants[name], symmetry, index)
    ) {
      picked[index] = 1;
      highlighted += 1;
    }
  }

  const expansion: SiteExpansion = (sublattice, cell) => {
    const index = siteIndexAt(sublattice, cell);
    if (index === null) {
      return [];
    }
    const k = occupation[index];
    if (k === undefined) {
      return [];
    }
    const from =
      picked !== null && picked[index] === 1 ? spheresHighlighted : spheres;
    return from[sublattice]?.[k] ?? [];
  };

  // The configuration's own asymmetric unit and site point group at a site of
  // the block, for the hover card. Addressed by `(sublattice, cell)` because
  // that is what a site of the block is named by; the linear index it converts
  // to is what the symmetry answer is ordered by.
  const siteSymmetry: SiteSymmetryAt = (sublattice, cell) => {
    if (symmetry === null) {
      return null;
    }
    const index = siteIndexAt(sublattice, cell);
    if (index === null) {
      return null;
    }
    const unit = asymmetricUnitAt(symmetry, index);
    return unit === null
      ? null
      : {
          site_name: unit.name,
          pointgroup_international: unit.pointgroup_international,
          pointgroup_schoenflies: unit.pointgroup_schoenflies,
        };
  };

  return {
    table,
    expansion,
    siteSymmetry,
    legend: configurationLegendEntries(
      geometry.sites,
      occupants,
      drawn,
      atomParams,
      fallbackColor,
    ),
    // Null rather than zero when nothing is highlighted: zero is the honest
    // answer to a question nobody asked, and it is what leaves the chip off.
    highlighted: highlight === null ? null : highlighted,
  };
}
