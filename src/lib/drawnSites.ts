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
}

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
): DrawnSite[] {
  const [a, b, c] = geometry.lattice_vectors;
  const drawn: DrawnSite[] = [];

  // One atom: basis site `s`, translated by the lattice point `(i, j, k)`, and
  // then carried by whatever the applied operations add up to.
  const place = (s: number, [i, j, k]: number[]) => {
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
    const x = [0, 1, 2].map((d) => r[d] + i * a[d] + j * b[d] + k * c[d]);
    const M = siteTransform.matrix;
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
    });
  };

  // With a translation per site, each basis site goes where it was put; with
  // one per cell, every basis site of a cell shares its cell's. The per-site
  // list is cell-major and basis-minor, which is the order this loop would
  // have produced anyway.
  const n = geometry.sites.length;
  const points = siteLatticePoints ?? latticePoints;
  const perSite = siteLatticePoints != null;

  for (let index = 0; index < points.length; index++) {
    const first = perSite ? index % n : 0;
    const last = perSite ? first : n - 1;
    for (let s = first; s <= last; s++) {
      place(s, points[index]);
    }
  }

  if (ghosts) {
    for (let index = 0; index < ghosts.sublattices.length; index++) {
      place(ghosts.sublattices[index], ghosts.latticePoints[index]);
    }
  }

  return drawn;
}

