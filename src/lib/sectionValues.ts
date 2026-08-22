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

// With the extension, unlike the type-only import above: a type import is
// erased before node sees it, and a value import is not.
import type {PrimBackgroundGrid, PrimCellLines} from "./primViewOptions";
import {UNHIGHLIGHTED_SCALE_DEFAULT} from "./primViewOptions.ts";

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

// A marker size, written as the rail writes it.
//
// Two decimals rather than one, because the sliders step by five hundredths
// and by hundredths and a reading that rounds them away denies the control
// that is right beside it -- the section's rows carry this same text, and a
// row that says `0.10×` while its slider sits on 0.12 is worse than a
// character wider.
//
// A multiple, and marked as one: both sizes are a multiple of something the
// marker already has -- the species' own radius, and a highlighted site's
// size.
export function markerSizeText(scale: number): string {
  return `${scale.toFixed(2)}×`;
}

// The width of a highlighted site's outline, written the same way.
//
// A length in the crystal's own coordinates, and **no unit is named**. A CASM
// structure file's lattice vectors are numbers: Angstroms is what the
// converters that write them use, and nothing in the format requires it. So
// this viewer draws in whatever units its prim was written in and says so by
// saying nothing -- as the hover card already does for a site's Cartesian
// coordinate.
//
// What the bare number does say is that this is *not* a multiple, which is the
// whole point of the setting: the outline is drawn at a width of its own
// rather than at a fraction of whatever it surrounds, so shrinking the markers
// to see more of a block leaves the highlight exactly as wide as it was. The
// `×` on the two rows above it is what tells them apart.
export function outlineWidthText(width: number): string {
  return width.toFixed(2);
}

// 2. Markers -- always a value.
//
// The site size always. The unhighlighted size as a second reading, but only
// when it has been moved off full size: it is the setting that can empty the
// drawing of everything but the highlight, and that is worth explaining
// without opening the section. Passing it as undefined -- which is what a page
// with nothing highlighted does -- leaves it off, since the setting does
// nothing then.
//
// The highlight width is deliberately not a third reading. A thicker or
// thinner ring explains itself on screen, where missing atoms do not, and
// three readings on a header is a list rather than a sentence.
export function markersValue(
  markerScale: number,
  unhighlightedScale?: number,
): string {
  const size = `size ${markerSizeText(markerScale)}`;
  return unhighlightedScale === undefined ||
    unhighlightedScale === UNHIGHLIGHTED_SCALE_DEFAULT
    ? size
    : `${size}, rest ${markerSizeText(unhighlightedScale)}`;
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
