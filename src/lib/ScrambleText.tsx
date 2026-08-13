// A line of text that locks in left to right out of a scramble, the way the
// wordmark's characters do under the intro's sweep.
//
// Used for the app list on the landing page, which arrives once the wordmark
// has finished converting. There is no sweep to key it to there, so it runs on
// a timer instead -- and on a stagger, so the items land one after another.
//
// The site is set in a monospace face, so a scrambling line is exactly as wide
// as the line it becomes and nothing moves while it runs.

import {useEffect, useState} from "react";

import {LIST_REVEAL, hash01, lockedCount, scrambleGlyph} from "./glitch";

interface ScrambleTextProps {
  text: string;

  // Run the scramble-in when this turns true. Until then the text holds its
  // space but is not drawn, so the row it sits in does not change height.
  start: boolean;

  delayMs?: number;
}

export default function ScrambleText(props: ScrambleTextProps) {
  const {text, start, delayMs = 0} = props;

  const [display, setDisplay] = useState(text);
  const [waiting, setWaiting] = useState(start);

  useEffect(() => {
    if (!start) {
      // Not this item's turn yet -- or not an intro at all, in which case the
      // text is simply already there.
      setDisplay(text);
      setWaiting(false);
      return;
    }

    setWaiting(true);
    const seed = Math.floor(Math.random() * 0x7fffffff);
    const chars = Array.from(text);
    const begin = performance.now() + delayMs;

    let frame = requestAnimationFrame(function tick(now) {
      const t = now - begin;
      if (t < 0) {
        frame = requestAnimationFrame(tick);
        return;
      }
      setWaiting(false);

      if (t >= LIST_REVEAL.scrambleMs) {
        setDisplay(text);
        return;
      }

      const locked = lockedCount(t / LIST_REVEAL.scrambleMs, chars.length);
      setDisplay(
        chars
          .map((ch, i) => {
            if (i < locked || ch === " ") return ch;
            // Offset the seed by the character's place so neighbours do not
            // roll onto the same glyph together.
            return scrambleGlyph(seed, i + Math.floor(hash01(seed, i) * 17), t, LIST_REVEAL.rollMs);
          })
          .join(""),
      );
      frame = requestAnimationFrame(tick);
    });

    return () => cancelAnimationFrame(frame);
  }, [start, text, delayMs]);

  return <span style={{visibility: waiting ? "hidden" : "visible"}}>{display}</span>;
}
