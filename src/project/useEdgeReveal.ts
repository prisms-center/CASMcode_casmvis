// A panel that tucks itself against an edge of the window and comes back when
// the pointer is brought near it, in the manner of a hidden dock.
//
// Shared by the top bar and the sidebar, which differ only in which edge they
// sit against and how far they reach into the page.

import {useEffect, useRef, useState} from "react";

import {
  ChromeReveal,
  HIDE_BEYOND_PX,
  INITIAL_SHOW_MS,
  SHOW_WITHIN_PX,
} from "./chrome";

// `enabled` is false for a panel a page does not have, which then never shows
// and never listens.
export function useEdgeReveal(
  edge: "top" | "left",
  extent: number,
  enabled: boolean = true,
): ChromeReveal {
  const [shown, setShown] = useState(enabled);
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!enabled) {
      return;
    }
    // Whether one of the panel's selectors is showing its list.
    //
    // The list is drawn in a portal, well away from the panel in the
    // document, so neither the pointer being over it nor focus being in it
    // says anything about the panel. What does is the selector itself, which
    // is in the panel and is marked expanded for as long as its list is open
    // -- and picking from a list means reaching out past where the panel
    // would otherwise leave.
    const isChoosing = () =>
      panelRef.current?.querySelector('[aria-expanded="true"]') != null;

    const timer = setTimeout(() => {
      if (!isChoosing()) {
        setShown(false);
      }
    }, INITIAL_SHOW_MS);

    // Setting the state it already has is no change at all to react, so this
    // costs a comparison per pointer move and nothing else.
    const onPointerMove = (event: MouseEvent) => {
      const distance = edge === "top" ? event.clientY : event.clientX;
      if (distance <= SHOW_WITHIN_PX) {
        setShown(true);
      } else if (distance > extent + HIDE_BEYOND_PX && !isChoosing()) {
        setShown(false);
      }
    };

    window.addEventListener("mousemove", onPointerMove);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mousemove", onPointerMove);
    };
  }, [edge, extent, enabled]);

  return {shown: shown && enabled, panelRef};
}
