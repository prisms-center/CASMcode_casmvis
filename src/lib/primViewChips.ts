// What the chips in the bar above the drawing say.
//
// The chips carry only what the Summary block does not. That block holds the
// lattices, the matrices and the volumes -- everything that follows from the
// settings -- so the chips are left with what changes as the *drawing* does:
// how many sites are on screen, and how many of them are picked out. See the
// decision of 2026-08-21 in `Prim_viewer_design.md`.
//
// Periodic images are not counted as sites: an image is the same cell's atom
// seen again at a far face, not more of the block. Neither is the count of
// them written on the chip -- a bar over the drawing is read at a glance, and
// a second number there is one to work out rather than to take in. What says
// so is the hover on both chips.
//
// Kept apart from the drawing, as `sectionValues.ts` and `primViewOptions.ts`
// are, so the wording can be read and tested without three.js coming with it.
// It follows the same rules those do: lower case, a comma between two
// readings of one thing and no other punctuation, and a bare count carries no
// unit.

// How much of the prim is drawn, as the view counts it.
//
// The view is where these come from because the view is what builds them: the
// basis expanded over the drawn cells, with the images appended. `highlighted`
// is null when nothing is highlighted at all -- not zero, which would be the
// honest answer to a question nobody asked -- and that is what leaves the
// second chip off.
export interface PrimDrawnCounts {
  sites: number;
  images: number;
  highlighted: number | null;
}

// One chip per reading, in the order they are drawn.
//
// Two at most, because there are only two things to say: how much is drawn,
// and how much of it is picked out. `counts.images` is not written on either
// -- it is carried so that what the hover says stays true to what is on
// screen, and so that the number is there if the bar ever wants it.
export function primViewChips(counts: PrimDrawnCounts): string[] {
  const drawn = countOf(counts.sites, "site");

  return counts.highlighted === null
    ? [drawn]
    : [drawn, `${counts.highlighted} highlighted`];
}

// What the hover on both chips says. One sentence, and the same on each: the
// question a count raises is the same whichever of the two raised it.
export const CHIP_HOVER = "count does not include periodic images";

// A count and the thing counted, pluralised. Spelled out rather than written
// `site(s)`: the bar is read at a glance, and a parenthesis in the middle of a
// count is a thing to decode.
//
// "highlighted" needs none of this -- it is an adjective, and one of them is
// as highlighted as six.
function countOf(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}
