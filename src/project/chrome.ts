import {createContext, useContext} from "react";

// The furniture around a page: the logo in the corner, the bar that comes
// down from the top, and the sidebar that comes out from the left.
//
// Neither panel takes any room when it is away, so a page has the whole
// window. What keeps them reachable is a band of empty page along the top and
// left edges: nothing is drawn in it, so the pointer can be brought to an
// edge without passing over anything, and the panel arrives before the
// pointer reaches the very edge of the screen -- where, in full screen, the
// browser's own controls are waiting.

// The logo, which sits in the corner and never moves: the bar comes out to
// the right of it and the sidebar below it. Tall enough that a small select
// standing in the bar beside it has room for its floating label.
export const LOGO_SIZE = 64;

// The empty band along the top and left of a page.
export const REVEAL_BAND = 36;

// How near an edge the pointer brings a panel out, and how far past the panel
// it has to go before the panel leaves again. The first is inside the band,
// so a panel is never armed by pointing at something the page has drawn; the
// second is generous, so reaching into a panel does not dismiss it.
export const SHOW_WITHIN_PX = 32;
export const HIDE_BEYOND_PX = 24;

// The sliver of a panel left showing while it is away, so that there is
// something to see and to aim at.
export const PEEK_PX = 3;

export const SIDEBAR_WIDTH = 200;

// How long a page shows its panels before tucking them away, so that it says
// what it is before getting out of the way.
export const INITIAL_SHOW_MS = 2000;

// The logo and the wordmark together, at the head of both the bar and the
// sidebar: as wide as the sidebar, as tall as the bar, so the two agree
// wherever they meet.
export const BRAND_WIDTH = SIDEBAR_WIDTH;
export const CHROME_HEIGHT = LOGO_SIZE;

// What anything that hides and reveals itself is lifted off the page by. The
// shadow is the sign that a thing came from an edge and will go back.
export const REVEAL_ELEVATION = 4;

// What the bar and the sidebar publish about themselves, so that the brand in
// the corner can come out with whichever of them the pointer asked for.
export interface ChromeReveal {
  shown: boolean;
  panelRef: React.MutableRefObject<HTMLElement | null>;
}

export interface Chrome {
  bar: ChromeReveal;
  sidebar: ChromeReveal;
}

export const ChromeContext = createContext<Chrome | null>(null);

export function useChrome(): Chrome {
  const chrome = useContext(ChromeContext);
  if (chrome === null) {
    throw new Error("the page chrome is only available inside the layout");
  }
  return chrome;
}
