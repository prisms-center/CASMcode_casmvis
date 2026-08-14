// Where each atom of a drawn block goes.
//
// Kept clear of the payload module so that it depends on nothing but types and
// the lattice arithmetic next door, and can be tested on its own: the placement
// here is easy to get wrong in ways that only show as a jump on screen, and a
// test says so directly.

import type {PrimGeometryData, PrimSiteInfo} from "./primGeometry.ts";
import {NO_CELL_SHIFT, NO_ROTATION, NO_TRANSLATION} from "./cellTranslation.ts";

// --- Drawing ---

// One sphere to draw: a basis site, in one of the unit cells drawn.
export interface DrawnSite {
  site: PrimSiteInfo;

  // Which unit cell the site is drawn in, as (i, j, k) multiples of the
  // lattice vectors.
  image: [number, number, number];

  coordinate_cart: number[];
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
// `cellShift` moves the whole block by that many prim cells, which is how the
// drawn cell is brought around the Cartesian origin -- see
// `centeringCellShift`. Each site is reported in the cell it is really drawn
// in, so a shifted block reads off the same way an unshifted one does.
//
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
// `cellShift` still says which cells are being drawn, and so what each site is
// reported as sitting in; it does not place them.
export function makeDrawnSites(
  geometry: PrimGeometryData,
  latticePoints: number[][],
  siteLatticePoints?: number[][] | null,
  cellShift: number[] = NO_CELL_SHIFT,
  siteTransform: {matrix: number[][]; translation: number[]} = {
    matrix: NO_ROTATION,
    translation: NO_TRANSLATION,
  },
): DrawnSite[] {
  const [a, b, c] = geometry.lattice_vectors;
  const drawn: DrawnSite[] = [];

  // With a translation per site, each basis site goes where it was put; with
  // one per cell, every basis site of a cell shares its cell's. The per-site
  // list is cell-major and basis-minor, which is the order this loop would
  // have produced anyway.
  const n = geometry.sites.length;
  const points = siteLatticePoints ?? latticePoints;
  const perSite = siteLatticePoints != null;

  for (let index = 0; index < points.length; index++) {
    const [i, j, k] = points[index];

    // Which cell the site ends up drawn in, for reporting only. `cellShift` is
    // the whole cells the lattice has been moved by, and the site is moved by
    // them too -- but through `siteTransform`, which carries all of it. Taking
    // them off here as well would move the atoms twice, once with the cells
    // and once with the translation that put the cells there.
    const cell: [number, number, number] = [
      i - cellShift[0],
      j - cellShift[1],
      k - cellShift[2],
    ];

    const first = perSite ? index % n : 0;
    const last = perSite ? first : n - 1;
    for (let s = first; s <= last; s++) {
      const site = geometry.sites[s];
      const r = site.coordinate_cart;
      // Where the site sits in the block as the server describes it, before
      // the operations that have been applied to it.
      const x = [0, 1, 2].map(
        (d) => r[d] + i * a[d] + j * b[d] + k * c[d],
      );
      const M = siteTransform.matrix;
      drawn.push({
        site,
        image: cell,
        coordinate_cart: [0, 1, 2].map(
          (d) =>
            M[d][0] * x[0] +
            M[d][1] * x[1] +
            M[d][2] * x[2] +
            siteTransform.translation[d],
        ),
      });
    }
  }

  return drawn;
}

