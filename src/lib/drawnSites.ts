// Where each atom of a drawn block goes.
//
// Kept clear of the payload module so that it depends on nothing but types and
// the lattice arithmetic next door, and can be tested on its own: the placement
// here is easy to get wrong in ways that only show as a jump on screen, and a
// test says so directly.

import type {PrimGeometryData, PrimSiteInfo} from "./primGeometry.ts";
import {NO_ROTATION, NO_TRANSLATION} from "./cellTranslation.ts";

// --- Drawing ---

// One sphere to draw: a basis site, in one of the unit cells drawn.
export interface DrawnSite {
  site: PrimSiteInfo;

  coordinate_cart: number[];

  // The integral site coordinate `(b, i, j, k)` this atom was placed at,
  // before `siteTransform` carried it anywhere -- `site.sublattice` is `b`,
  // and this is `(i, j, k)`. Kept alongside the Cartesian coordinate so that a
  // symmetry operation's `SiteCoordinateRepData` can be applied to it
  // directly, which is exact, rather than matching the carried Cartesian
  // point back to a basis site, which is only ever right up to a tolerance.
  cell: [number, number, number];

  // Which entry of the view's draw-parameter table this sphere takes its color
  // and radius from. The sublattice when the block is drawn as the prim's
  // default occupants, which is what the prim viewer draws and so what the
  // table is indexed by there; for a configuration the caller builds a table of
  // its own and this names an entry of that.
  drawIndex: number;

  // Whether this sphere is a periodic image rather than a site of the block.
  //
  // The images are appended after the sites, so their position in the list
  // used to say so. It no longer does on its own: a site can contribute more
  // than one sphere, so the boundary is no longer at a fixed offset.
  isGhost: boolean;

  // Which atom of its occupant this sphere is: 0 for an atomic occupant, and
  // for every sphere of a block drawn as its default occupants. A molecular
  // occupant contributes one sphere per atom, numbered from 0.
  //
  // Counting the *sites* on screen is counting the spheres with `atomIndex ===
  // 0`, which is what the chips above the drawing report -- one CO on a site is
  // one site, whatever it is drawn as.
  atomIndex: number;

  // The occupant on the site, and which of its atoms this sphere is. Null for
  // a block drawn as its default occupants, where the site's own
  // `default_occ` is the answer and nothing has chosen otherwise.
  occupant: string | null;
  atom: string | null;
}

// One sphere to draw at a site, as `SiteExpansion` describes it.
export interface SiteSphere {
  drawIndex: number;

  // Where the sphere sits relative to the site, in Angstroms. All zeros for an
  // atom that is the site.
  offset_cart: number[];

  occupant: string | null;
  atom: string | null;
}

// What to draw at one site of the block.
//
// Called once per site and once per image. Returning an empty list draws
// nothing there, which is how a vacancy is hidden.
//
// This is where a configuration enters the drawing: the prim viewer passes
// none and every site is one sphere of its own sublattice, while the
// enumerations viewer passes one that reads the occupation and expands a
// molecular occupant into its atoms. The geometry either side of it is the
// same.
// A site is named by the pair `(sublattice, cell)` and by nothing else.
//
// It is deliberately not given a linear index, even though this file now walks
// the block in the same order CASM indexes it. The block is not always the
// supercell: it may repeat the configuration's cell, and it carries periodic
// images that belong to no cell of it at all. For those the walk's own position
// is past the end of any per-site array, so the position is not an index into
// one and must not be offered as though it were -- the caller finds its entry
// by carrying the lattice point back inside, which answers for a repeat and an
// image alike.
//
// Handing over the walk's position, under a name suggesting it indexed the
// occupation, is what made the occupation read off the wrong sites once
// already.
export type SiteExpansion = (sublattice: number, cell: number[]) => SiteSphere[];

// The periodic images that close the drawn cells, as the server describes
// them: which basis site each is of, and the lattice translation to apply to
// it. From `SupercellData`, unchanged -- which images there are is CASM's
// answer, and it is given in the same terms a drawn site is.
export interface GhostSites {
  sublattices: number[];
  latticePoints: number[][];
}

// The basis sites, repeated over the unit cells of a supercell.
//
// The cells come from the server, which asks CASM for them, so an arbitrary
// transformation matrix draws as readily as a diagonal one -- the cells of a
// sheared supercell are not a box and cannot be reached by counting along the
// lattice vectors.
//
// Every site is drawn once per cell and no more: a site at the cell origin is
// not repeated at the other corners of its cell, since those are the same site
// of neighboring cells, drawn when those cells are.
// `siteTransform` is the operation the sites have been carried by: an atom of
// the block described here is drawn at `matrix x + translation`.
//
// The sites are carried rather than asked for again, and that is what makes a
// step of the operation stepper land without moving anything. A symmetry
// operation does not carry the *block* onto a block the server would describe:
// each basis site picks up a lattice translation of its own, so a set of whole
// primitive cells comes back as those cells with the sublattices displaced
// between them, and the wrapped placement comes back as the sites of a
// parallelepiped that has been shifted. Whichever answer the server gives for
// the supercell the operation lands on, it is a different window on the
// crystal from the one the atoms actually travelled to. Carrying them is the
// only way to draw where they went.
//
// `ghosts` are drawn after the sites and in every other way as the sites are:
// same size, same color, same hover, and carried by the same transform in the
// same loop. An image is an atom of the crystal like any other, and the only
// thing that separates it from a site of the block is that the block stops
// short of it. Which images there are was settled when the block was drawn and
// is not asked again -- see `SupercellData.ghost_sublattices`.
export function makeDrawnSites(
  geometry: PrimGeometryData,
  latticePoints: number[][],
  siteLatticePoints?: number[][] | null,
  siteTransform: {matrix: number[][]; translation: number[]} = {
    matrix: NO_ROTATION,
    translation: NO_TRANSLATION,
  },
  ghosts?: GhostSites | null,
  expand?: SiteExpansion | null,
): DrawnSite[] {
  const [a, b, c] = geometry.lattice_vectors;
  const drawn: DrawnSite[] = [];

  // One site: basis site `s`, translated by the lattice point `(i, j, k)`, and
  // then carried by whatever the applied operations add up to. It draws one
  // sphere per atom of whatever occupies it, which is one sphere unless
  // something says otherwise.
  const place = (s: number, [i, j, k]: number[], isGhost: boolean) => {
    const site = geometry.sites[s];
    // A sublattice this basis does not have. Nothing in one server answer can
    // name one, but the lattice points and the images are described against
    // the basis they were asked for, and a page that has just changed prim
    // holds the new basis before the new answers arrive. Skipped rather than
    // drawn wrong, and skipped rather than thrown: what is on screen for the
    // frame is a picture with an atom missing, which the next answer replaces.
    if (site === undefined) {
      return;
    }
    const r = site.coordinate_cart;
    // Where the site sits in the block as the server describes it, before
    // the operations that have been applied to it.
    const x0 = [0, 1, 2].map((d) => r[d] + i * a[d] + j * b[d] + k * c[d]);
    const M = siteTransform.matrix;

    const spheres = expand != null ? expand(s, [i, j, k]) : DEFAULT_SPHERES(s);

    for (let n = 0; n < spheres.length; n++) {
      const sphere = spheres[n];
      // The atom's offset within its occupant is added *before* the operation
      // is applied, so a molecule turns with the crystal rather than keeping
      // its original orientation at a turned site. That is also what makes the
      // drawing agree with the occupant the operation lands on: a CO.x carried
      // by a 4-fold is drawn exactly where CO.y sits.
      const x = [0, 1, 2].map((d) => x0[d] + sphere.offset_cart[d]);
      drawn.push({
        site,
        coordinate_cart: [0, 1, 2].map(
          (d) =>
            M[d][0] * x[0] +
            M[d][1] * x[1] +
            M[d][2] * x[2] +
            siteTransform.translation[d],
        ),
        cell: [i, j, k],
        drawIndex: sphere.drawIndex,
        isGhost,
        atomIndex: n,
        occupant: sphere.occupant,
        atom: sphere.atom,
      });
    }
  };

  // The block, walked in CASM's own linear site index order: sublattice-major,
  // `b * n_unitcells + c`. The sublattice leads and the cells run under it, so
  // a whole sublattice is a contiguous run -- which is the order CASM's
  // per-site arrays come in, and the reason this file matches them rather than
  // taking the drawing's convenience.
  //
  // With a translation per site, each basis site goes where it was put, and
  // the list is already in this order: `index / n_unitcells` is its sublattice.
  // With one per cell, every basis site of a cell shares its cell's, so the
  // same order is produced by putting the basis on the outside.
  const n = geometry.sites.length;
  const n_unitcells = latticePoints.length;

  if (siteLatticePoints != null) {
    for (let index = 0; index < siteLatticePoints.length; index++) {
      place(Math.floor(index / n_unitcells), siteLatticePoints[index], false);
    }
  } else {
    for (let s = 0; s < n; s++) {
      for (let c = 0; c < n_unitcells; c++) {
        place(s, latticePoints[c], false);
      }
    }
  }

  if (ghosts) {
    for (let index = 0; index < ghosts.sublattices.length; index++) {
      place(ghosts.sublattices[index], ghosts.latticePoints[index], true);
    }
  }

  return drawn;
}

// One sphere at the site, taking its draw parameters from the sublattice.
// What a block is drawn as when nothing has said otherwise.
function DEFAULT_SPHERES(sublattice: number): SiteSphere[] {
  return [
    {
      drawIndex: sublattice,
      offset_cart: NO_TRANSLATION,
      occupant: null,
      atom: null,
    },
  ];
}

// How many of a drawn list are sites of the block, and how many are images.
//
// Counted rather than sliced: the images are still appended after the sites,
// but a site can contribute more than one sphere, so neither count is a fixed
// offset into the list any more. A site is counted once however many spheres
// it drew -- one CO on a site is one site.
export function countDrawnSites(drawn: DrawnSite[]): {
  sites: number;
  images: number;
} {
  let sites = 0;
  let images = 0;
  for (const item of drawn) {
    if (item.atomIndex !== 0) {
      continue;
    }
    if (item.isGhost) {
      images += 1;
    } else {
      sites += 1;
    }
  }
  return {sites, images};
}

