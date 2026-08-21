// What a closed settings section says on its header.
//
// Every section carries its current value on the right of its title, so the
// rail can be read without opening anything. The wording rules, and the table
// these are written from, are in `Prim_viewer_design.md`:
//
//   - Lower case, except what is a proper name in the crystal -- species,
//     Hermann-Mauguin symbols, lattice vector labels.
//   - A comma separates two readings of one section; nothing else is
//     punctuated.
//   - A number that has a unit carries it (`1.0x`); a bare count does not.
//   - A section whose default is *nothing chosen* says nothing until something
//     is chosen, and returns null here. A section that always has a value
//     always says it.
//
// Kept apart from the drawing, as `primViewOptions.ts` is, so that these can
// be read and tested without three.js coming with them. The wording is this
// file's own and deliberately not the labels the controls carry: a control
// names a choice in a list ("Single point"), a header reads as a sentence
// about what is on screen ("single point, unit cells").

import type {PrimBackgroundGrid, PrimCellLines} from "./primViewOptions";

const CELL_LINES_WORDING: Record<PrimCellLines, string> = {
  primitive: "primitive cells",
  unit: "unit cells",
  supercell: "supercell only",
  none: "no cells",
};

const BACKGROUND_GRID_WORDING: Record<PrimBackgroundGrid, string> = {
  none: "",
  primitive: "primitive cells",
  unit: "unit cells",
  supercell: "supercells",
};

// What each highlightable attribute is called on a header.
//
// Short names of this section's own, not the labels the select carries: the
// rail has about twenty-seven characters to the right of a title, and
// "Default occupant (chemical name)" spends thirty-two before the value.
// A space joins the two, not a dash, since nothing but a comma is punctuated.
//
// The four occupant attributes all take a species for a value, so the tag is
// what tells them apart -- without it, `Si` reads the same whether it is the
// occupant a site is drawn as, that occupant's chemical name, or one of the
// occupants the site merely allows. `b` is the sublattice index in CASM's own
// notation for a site, `(b, i, j, k)`.
const HIGHLIGHT_TAGS: Record<string, string> = {
  sublattice: "b",
  site_name: "equiv.",
  default_occ: "occ.",
  default_chemical_name: "chem.",
  occ_dof: "allows",
  occ_dof_chemical_name: "allows chem.",
  local_dof: "DoF",
  pointgroup_international: "site sym.",
  pointgroup_schoenflies: "site sym.",
};

// 1. Highlighting -- nothing until an attribute is chosen.
export function highlightingValue(key: string, value: string): string | null {
  if (value === "") {
    return null;
  }
  const tag = HIGHLIGHT_TAGS[key];
  return tag === undefined ? value : `${tag} ${value}`;
}

// 2. Markers -- always a value. A size relative to the species' own radius, so
// it carries its unit.
export function markersValue(markerScale: number): string {
  return `size ${markerScale.toFixed(1)}×`;
}

// 3. Supercell -- nothing.
//
// The section is the one that always has a value and never says it: what its
// header could carry -- the shape of the cell, the volume, the matrix itself
// -- is written in full in the Summary block at the head of the rail, two
// inches above it. The wording that read it off the product of `T` and
// `Mult.` is in the history, should the block ever leave the head of the rail.

// 4. Symmetry -- nothing until an operation is chosen. CASM's own description
// of the operation, which is a proper name and keeps its case.
export function symmetryValue(description: string | null | undefined): string | null {
  return description === null || description === undefined || description === ""
    ? null
    : description;
}

// 5. View options -- always a value.
//
// Which cells are outlined, and nothing else. The projection used to be named
// here too, and is not any more: it is set in the bar above the drawing, and a
// header that reads out a setting its section does not hold sends the reader
// to the wrong place to change it.
export function viewOptionsValue(cellLines: PrimCellLines): string {
  return CELL_LINES_WORDING[cellLines];
}

// 6. Background grid -- nothing until a lattice is chosen. Which lattice the
// grid is drawn from; which cell of it, and which vectors, are left to the
// section itself.
export function backgroundGridValue(grid: PrimBackgroundGrid): string | null {
  return grid === "none" ? null : BACKGROUND_GRID_WORDING[grid];
}
