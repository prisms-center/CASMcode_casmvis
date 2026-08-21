// The CASM wordmark, drawn rather than imported, so that the landing page can
// play the intro: the lattice arrives on its own, a terminal cursor blinks
// beside it, "CASM" is typed in, and a glitch then sweeps the mark and writes
// the tagline.
//
// The logo files cannot do this. `logo.svg` does have live <text>, but
// `logo_dark_outline.svg` carries the same words as <path> outlines, and an
// <img> puts either of them out of reach of the DOM in any case. Drawing the
// mark here gives one component for both themes instead of two hand-maintained
// files, and type that can be set at run time.
//
// The lattice is transcribed from `logo.svg` -- same viewBox, same coordinates
// -- with the palette from `logo_dark_outline.svg` for dark mode, which
// recolors navy to lime and gold to teal. What is not taken from the logo file
// is its type: both lines are set in the site's Roboto Mono, fitted to the
// widths the printed logo gives them, so the mark keeps its proportions while
// the words are written in the face the rest of the site is set in.
//
// Every character is its own <text> element, in both the playing and the
// resting state, so that the two share one geometry and the wordmark cannot
// shift when the play ends. That makes the mark a picture as far as assistive
// technology is concerned, which is what `role` and `aria-label` say.

import {useCallback, useEffect, useId, useMemo, useRef, useState} from "react";

import {useColorMode} from "../ColorModeContext";
import {
  INTRO,
  charPhaseAt,
  chromaAt,
  circleDropout,
  cursorVisible,
  evenCenters,
  fitFontSize,
  jitterAt,
  makeSlices,
  scanlineOpacity,
  scrambleGlyph,
  sweepX,
  typedCount,
  typingCursorAt,
} from "./glitch";

export const VIEW_WIDTH = 564.44;
export const VIEW_HEIGHT = 189.58;

const TAGLINE = "A Clusters Approach to Statistical Mechanics";

// How a line arrives. The wordmark is typed into the cursor's cell before the
// takeover; the tagline is written by the takeover itself, out of the noise
// under its edge, and is not on screen at all until then.
type LineArrival = "typed" | "written";

interface LineSpec {
  text: string;

  // Left edge of the line, and its baseline, as the printed logo sets them.
  // Both lines run from there to the right edge of the frame.
  x: number;
  baseline: number;

  // The size the printed logo sets the line at. It is what the monospace
  // setting starts from: kept where the line fits, reduced where it would
  // otherwise overrun.
  size: number;

  arrival: LineArrival;
}

const LINES: LineSpec[] = [
  {text: "CASM", x: 122.04, baseline: 134.14, size: 156.16, arrival: "typed"},
  {text: TAGLINE, x: 0.67, baseline: 170.04, size: 28.58, arrival: "written"},
];

// The site's face, as the MUI theme names it: Roboto Mono, self-hosted from
// `@fontsource/roboto-mono` so that it is served by whatever serves the app.
const MONO = '"Roboto Mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const MONO_WEIGHT = 400;

// Cap height as a fraction of the font size, near enough for Roboto Mono. It
// sets how tall the block cursor is drawn: a cursor is the height of the
// capitals it sits beside, not of the em.
const CAP_HEIGHT = 0.72;

// The lattice, from `logo.svg`. Lines first, then the two circles that are
// clipped to the square -- the lattice continuing past the edge of the frame
// -- then the square, then the sites.
const LATTICE_LINES: [number, number, number, number][] = [
  [0.67, 78.1, 117.84, 78.1],
  [0.5, 99.76, 47.23, 18.82],
  [90.5, 136.09, 22.85, 18.92],
  [23.66, 135.98, 91.18, 19.03],
  [67.85, 135.98, 117.84, 49.39],
  [46.09, 135.98, 0.3, 56.64],
  [0.5, 116.5, 117.67, 116.5],
  [0.5, 39.7, 117.67, 39.7],
  [117.84, 105.89, 67.56, 18.82],
  [2.21, 135.98, 0.5, 133.03],
  [117.67, 29.44, 111.54, 18.82],
  [0.5, 22.76, 2.78, 18.82],
  [112.76, 135.98, 117.36, 128.01],
];

const SQUARE = {x: 0.5, y: 18.82, size: 117.17};
const SITE_RADIUS = 9.19;

// "core" and "edge" name the two colors the mark uses for its sites, by which
// sites take them rather than by the colors themselves, since light and dark
// do not map one to the other by hue: navy becomes lime and gold becomes teal.
type SiteRole = "core" | "edge";

const CLIPPED_SITES: {cx: number; cy: number; role: SiteRole}[] = [
  {cx: 123.02, cy: 38.7, role: "core"},
  {cx: 123.92, cy: 116.42, role: "core"},
];

const SITES: {cx: number; cy: number; role: SiteRole}[] = [
  {cx: 34.85, cy: 39.7, role: "edge"},
  {cx: 79.62, cy: 39.7, role: "edge"},
  {cx: 13, cy: 78.1, role: "edge"},
  {cx: 57.08, cy: 78.1, role: "core"},
  {cx: 101.26, cy: 78.1, role: "core"},
  {cx: 79.14, cy: 116.42, role: "edge"},
  {cx: 34.96, cy: 116.5, role: "edge"},
];

interface Palette {
  ink: string;
  core: string;
  coreStroke: string;
  coreStrokeWidth: number;
  edge: string;
  // The sweep edge and its trail.
  beam: string;
  // The two sides of the channel split.
  chromaA: string;
  chromaB: string;
}

function paletteFor(mode: string): Palette {
  return mode === "dark"
    ? {
      ink: "#ffffff",
      core: "#CBDB2A",
      coreStroke: "#ffffff",
      coreStrokeWidth: 1,
      edge: "#6DC8BF",
      beam: "#CBDB2A",
      chromaA: "#ff2d55",
      chromaB: "#00e5ff",
    }
    : {
      ink: "#000000",
      core: "#12375f",
      // The printed logo leaves the navy sites unstroked.
      coreStroke: "none",
      coreStrokeWidth: 0,
      edge: "#febc15",
      beam: "#0072b5",
      chromaA: "#ff2d55",
      chromaB: "#00b7c3",
    };
}

interface LineLayout {
  chars: string[];

  // Character centers. Monospace advances are all equal, so the line is laid
  // out by spreading its characters evenly across the width the printed logo
  // gives it -- which tracks "CASM" out, since Roboto Mono sets it narrower
  // than the logo does.
  centers: number[];

  size: number;

  // The glyph advance at the size actually used. Narrower than a cell
  // wherever the line is tracked out, and it is the glyph the cursor is
  // drawn to, not the cell.
  advance: number;

  width: number;
}

function measureLine(mono: SVGTextElement, spec: LineSpec): LineLayout {
  const chars = Array.from(spec.text);
  const n = chars.length;

  // The printed logo runs both lines to the right edge of the frame, so that
  // is what the type is fitted to. The mark's proportions come from the logo
  // rather than from whatever the browser makes of a font.
  const width = VIEW_WIDTH - spec.x;
  const measured = mono.getComputedTextLength();
  const size = fitFontSize(spec.size, measured, width);

  return {
    chars,
    centers: evenCenters(spec.x, width, n),
    size,
    advance: (measured / n) * (size / spec.size),
    width,
  };
}

// Whether the intro has run yet in this page load. Moving around the site
// through the router never re-evaluates this module, so returning to the
// landing page that way is quiet on this count alone.
let introPlayed = false;

// Whether the page was loaded on the landing page rather than somewhere else
// in the site. HashRouter keeps the route in the fragment, so this is what the
// fragment said before any in-app navigation moved it: arriving at a project
// page and then walking back to the landing page is not an arrival at the
// site, whatever the referrer says about where the tab came from.
const LOADED_ON_HOME =
  typeof window === "undefined" || ["", "#", "#/"].includes(window.location.hash);

function wasReloaded(): boolean {
  const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  return entry?.type === "reload";
}

// Whether the page that sent us here was one of ours. An empty referrer means
// nobody did: a new tab, a typed address, a bookmark.
function cameFromThisSite(): boolean {
  if (!document.referrer) return false;
  try {
    return new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

// The intro plays when the site is arrived at, and not when it is merely moved
// around in. That means a new tab, a link from somewhere else, or a refresh of
// the landing page -- but not the app bar's logo, which is a plain link and so
// loads the page afresh even though it never left the site. Referrers are what
// tell those apart, since to the browser they are the same kind of load.
//
// Anyone who has asked for less motion never sees it.
export function shouldPlayIntro(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  if (introPlayed || !LOADED_ON_HOME) return false;

  // Refreshing the landing page plays it again: it is the one case where being
  // sent here by this site is not a reason to stay quiet.
  if (wasReloaded()) return true;

  return !cameFromThisSite();
}

interface CasmWordmarkProps {
  width?: number;

  // Play the intro once the type has been measured. `onIntroDone` is called
  // when the wordmark settles, which is before the closing cursor has finished
  // blinking: the page fills in alongside it rather than waiting for it.
  intro?: boolean;
  onIntroDone?: () => void;
}

export default function CasmWordmark(props: CasmWordmarkProps) {
  const {width = 400, intro = false, onIntroDone} = props;

  const {mode} = useColorMode();
  const palette = paletteFor(mode);

  // React's generated ids carry colons, which are legal in an id but awkward
  // everywhere they are then referred to.
  const uid = useId().replace(/:/g, "");

  const [layout, setLayout] = useState<LineLayout[] | null>(null);
  const [playing, setPlaying] = useState(false);

  // Whether React draws the words at all. A play starts from a bare lattice
  // and writes them; everything else has them already written.
  const [written, setWritten] = useState(!intro);

  // One seed per play, so that a replay is not a repeat of the same accidents.
  // It is state rather than a local, since the bands the slices are clipped to
  // are rendered while their timing is animated.
  const [playSeed, setPlaySeed] = useState(() => Math.floor(Math.random() * 0x7fffffff));

  const measureRefs = useRef<(SVGTextElement | null)[]>([]);
  const charRefs = useRef<(SVGTextElement | null)[][]>(LINES.map(() => []));
  const markRef = useRef<SVGGElement>(null);
  const mainRef = useRef<SVGUseElement>(null);
  const sliceRefs = useRef<(SVGUseElement | null)[]>([]);
  const scanRef = useRef<SVGRectElement>(null);
  const beamRef = useRef<SVGGElement>(null);
  const typingCaretRef = useRef<SVGRectElement>(null);
  const closingCaretRef = useRef<SVGRectElement>(null);
  const siteRefs = useRef<(SVGCircleElement | null)[]>([]);

  const onIntroDoneRef = useRef(onIntroDone);
  onIntroDoneRef.current = onIntroDone;

  // Measure once the font is in hand. Measuring before it loads reads the
  // fallback's metrics, and every position in the mark is derived from them.
  useEffect(() => {
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const elements = measureRefs.current;
      if (elements.length < LINES.length || elements.some((el) => !el)) return;
      setLayout(LINES.map((spec, i) => measureLine(elements[i] as SVGTextElement, spec)));
    };

    const fonts = document.fonts;
    if (!fonts) {
      measure();
      return;
    }

    // Loading it explicitly matters: a font that is declared but not yet used
    // is not fetched, and `fonts.ready` can resolve before the request for it
    // has even gone out.
    fonts
      .load(`${MONO_WEIGHT} ${LINES[0].size}px "Roboto Mono"`)
      .catch(() => undefined)
      .then(() => fonts.ready)
      .then(measure);

    return () => {
      cancelled = true;
    };
  }, []);

  const beginPlay = useCallback(() => {
    if (!layout) return;
    // Marked on the way in rather than on the way out: an intro that was
    // walked out on partway through has still been seen.
    introPlayed = true;
    setWritten(false);
    setPlaySeed(Math.floor(Math.random() * 0x7fffffff));
    setPlaying(true);
  }, [layout]);

  // Start the intro as soon as there is something to play it on.
  const introRequested = useRef(false);
  useEffect(() => {
    if (!intro || !layout || introRequested.current) return;
    introRequested.current = true;
    beginPlay();
  }, [intro, layout, beginPlay]);

  useEffect(() => {
    if (!playing || !layout) return;

    const seed = playSeed;
    const slices = makeSlices(seed, VIEW_HEIGHT);
    const wordmark = layout[0];

    // What each character was last set to, so that a character that is not
    // changing costs nothing: only the band under the sweep edge is written.
    // Nothing is known until the first frame -- starting this at `false` would
    // let a replay skip the write that hides a character the last play left
    // visible, since the cache would already agree with what it wants.
    const drawn = LINES.map((_, i) =>
      layout[i].chars.map(() => ({visible: null as boolean | null, text: ""})),
    );

    let released = false;

    const draw = (t: number) => {
      const edge = sweepX(t, 0, VIEW_WIDTH);
      const typed = typedCount(t, wordmark.chars.length);

      LINES.forEach((spec, li) => {
        const line = layout[li];
        line.chars.forEach((ch, i) => {
          const element = charRefs.current[li][i];
          if (!element) return;

          const phase = charPhaseAt(edge, line.centers[i], INTRO.leadX);
          const visible = spec.arrival === "typed" ? i < typed : phase !== "before";
          const was = drawn[li][i];

          if (visible !== was.visible) {
            element.style.opacity = visible ? "1" : "0";
            was.visible = visible;
          }

          const text = visible && phase === "scrambling" ? scrambleGlyph(seed, li * 97 + i, t, INTRO.rollMs) : ch;
          if (text !== was.text) {
            element.textContent = text;
            was.text = text;
          }
        });
      });

      // The cursor that types the wordmark, and the one that closes the play
      // on the tagline's last cell.
      const cursor = typingCursorAt(t, wordmark.chars.length);
      if (typingCaretRef.current) {
        typingCaretRef.current.style.opacity = cursor?.lit ? "1" : "0";
        if (cursor) {
          const x = wordmark.centers[cursor.cell] - wordmark.advance / 2;
          typingCaretRef.current.setAttribute("x", x.toFixed(2));
        }
      }
      if (closingCaretRef.current) {
        closingCaretRef.current.style.opacity = cursorVisible(t) ? "1" : "0";
      }

      // The mark is knocked about as a whole, ghosts and all, so the transform
      // goes on the group every layer copies.
      const [jx, jy] = jitterAt(seed, t);
      markRef.current?.setAttribute("transform", `translate(${jx.toFixed(2)} ${jy.toFixed(2)})`);

      // Channel separation, as two offset silhouettes behind the mark. A
      // drop-shadow is enough for this and costs one property rather than two
      // more copies of the wordmark.
      const chroma = chromaAt(seed, t);
      if (mainRef.current) {
        mainRef.current.style.filter =
          chroma > 0
            ? `drop-shadow(${(-chroma).toFixed(2)}px 0 0 ${palette.chromaA})` +
              ` drop-shadow(${chroma.toFixed(2)}px 0 0 ${palette.chromaB})`
            : "";
      }

      slices.forEach((slice, i) => {
        const element = sliceRefs.current[i];
        if (!element) return;
        const active = t >= slice.t0 && t < slice.t1;
        element.style.opacity = active ? "1" : "0";
        element.setAttribute("transform", active ? `translate(${slice.dx} 0)` : "translate(0 0)");
      });

      if (scanRef.current) {
        scanRef.current.style.opacity = String(scanlineOpacity(t));
        scanRef.current.setAttribute("transform", `translate(0 ${((t / 55) % 4).toFixed(2)})`);
      }

      // The edge itself: a bright line so the takeover is something crossing
      // the mark, not a shimmer that happens to move.
      if (beamRef.current) {
        const crossing = t >= INTRO.sweepStartMs && t <= INTRO.sweepEndMs;
        beamRef.current.style.opacity = crossing ? "0.9" : "0";
        beamRef.current.setAttribute("transform", `translate(${edge.toFixed(2)} 0)`);
      }

      siteRefs.current.forEach((element, i) => {
        if (element) element.style.opacity = circleDropout(seed, i, t) ? "0" : "1";
      });

      // The wordmark is at rest here even though the closing cursor is still
      // blinking, so this is where the page is let in.
      if (!released && t >= INTRO.settleEndMs) {
        released = true;
        onIntroDoneRef.current?.();
      }
    };

    const start = performance.now();
    let frame = requestAnimationFrame(function tick(now) {
      const t = now - start;
      if (t < INTRO.totalMs) {
        draw(t);
        frame = requestAnimationFrame(tick);
        return;
      }
      // Land on the resting state exactly, whatever the last frame's timing.
      draw(INTRO.totalMs);
      setWritten(true);
      setPlaying(false);
    });

    return () => cancelAnimationFrame(frame);
  }, [playing, layout, playSeed, palette.chromaA, palette.chromaB]);

  // The bands are rendered as clip paths and their timing is animated, so both
  // sides have to be reading the same play.
  const sliceBands = useMemo(() => makeSlices(playSeed, VIEW_HEIGHT), [playSeed]);

  const wordmark = layout ? layout[0] : null;
  const tagline = layout ? layout[1] : null;

  return (
    <svg
      viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      width={width}
      height={(width * VIEW_HEIGHT) / VIEW_WIDTH}
      role="img"
      aria-label={`CASM: ${TAGLINE}`}
      onClick={beginPlay}
      style={{
        display: "block",
        margin: "auto",
        // The channel split and the slipped slices reach past the frame.
        overflow: "visible",
        opacity: layout ? 1 : 0,
        transition: "opacity 200ms ease-out",
      }}
    >
      <defs>
        <clipPath id={`${uid}-square`}>
          <rect x={SQUARE.x} y={SQUARE.y} width={SQUARE.size} height={SQUARE.size} />
        </clipPath>

        {sliceBands.map((slice, i) => (
          <clipPath key={i} id={`${uid}-slice-${i}`}>
            <rect x={-40} y={slice.y} width={VIEW_WIDTH + 80} height={slice.height} />
          </clipPath>
        ))}

        <pattern id={`${uid}-scan`} width={4} height={4} patternUnits="userSpaceOnUse">
          <rect width={4} height={2} fill={palette.ink} />
        </pattern>

        <linearGradient id={`${uid}-beam`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={palette.beam} stopOpacity="0" />
          <stop offset="1" stopColor={palette.beam} stopOpacity="0.35" />
        </linearGradient>

        <g id={`${uid}-mark`} ref={markRef}>
          {LATTICE_LINES.map(([x1, y1, x2, y2], i) => (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={palette.ink}
              strokeWidth={0.5}
              strokeMiterlimit={10}
            />
          ))}

          <g clipPath={`url(#${uid}-square)`}>
            {CLIPPED_SITES.map((site, i) => (
              <circle
                key={i}
                ref={(el) => {
                  siteRefs.current[i] = el;
                }}
                cx={site.cx}
                cy={site.cy}
                r={SITE_RADIUS}
                fill={palette.core}
                stroke={palette.coreStroke}
                strokeWidth={palette.coreStrokeWidth}
              />
            ))}
          </g>

          <rect
            x={SQUARE.x}
            y={SQUARE.y}
            width={SQUARE.size}
            height={SQUARE.size}
            fill="none"
            stroke={palette.ink}
            strokeMiterlimit={10}
          />

          {SITES.map((site, i) => (
            <circle
              key={i}
              ref={(el) => {
                siteRefs.current[CLIPPED_SITES.length + i] = el;
              }}
              cx={site.cx}
              cy={site.cy}
              r={SITE_RADIUS}
              fill={site.role === "core" ? palette.core : palette.edge}
              stroke={site.role === "core" ? palette.coreStroke : palette.ink}
              strokeWidth={site.role === "core" ? palette.coreStrokeWidth : 0.5}
            />
          ))}

          {layout &&
            LINES.map((spec, li) => (
              <g key={li}>
                {layout[li].chars.map((ch, i) => (
                  <text
                    key={i}
                    ref={(el) => {
                      charRefs.current[li][i] = el;
                    }}
                    x={layout[li].centers[i]}
                    y={spec.baseline}
                    textAnchor="middle"
                    fill={palette.ink}
                    style={{
                      fontFamily: MONO,
                      fontWeight: MONO_WEIGHT,
                      fontSize: `${layout[li].size}px`,
                      // Through the style rather than the attribute: the play
                      // writes `style.opacity`, and an inline style left over
                      // from one would win over an attribute set by React.
                      opacity: written ? 1 : 0,
                    }}
                  >
                    {ch}
                  </text>
                ))}
              </g>
            ))}
        </g>
      </defs>

      {/* Measured, then discarded: each line set at the size the printed logo
          gives it, to find how wide Roboto Mono makes it. */}
      {!layout &&
        LINES.map((spec, i) => (
          <text
            key={i}
            ref={(el) => {
              measureRefs.current[i] = el;
            }}
            x={spec.x}
            y={spec.baseline}
            opacity={0}
            aria-hidden="true"
            style={{fontFamily: MONO, fontWeight: MONO_WEIGHT, fontSize: `${spec.size}px`}}
          >
            {spec.text}
          </text>
        ))}

      <use ref={mainRef} href={`#${uid}-mark`} />

      {playing && (
        <>
          {sliceBands.map((_, i) => (
            <use
              key={i}
              ref={(el) => {
                sliceRefs.current[i] = el;
              }}
              href={`#${uid}-mark`}
              clipPath={`url(#${uid}-slice-${i})`}
              opacity={0}
            />
          ))}

          <rect
            ref={scanRef}
            x={-8}
            y={-8}
            width={VIEW_WIDTH + 16}
            height={VIEW_HEIGHT + 16}
            fill={`url(#${uid}-scan)`}
            opacity={0}
          />

          <g ref={beamRef} opacity={0} transform={`translate(${-INTRO.leadX} 0)`}>
            <rect x={-70} y={0} width={70} height={VIEW_HEIGHT} fill={`url(#${uid}-beam)`} />
            <rect x={-1} y={0} width={2} height={VIEW_HEIGHT} fill={palette.beam} />
          </g>

          {/* The cursor that types the wordmark: a plain block in the ink
              color, since the cell it sits in is empty until the keystroke
              lands. */}
          {wordmark && (
            <rect
              ref={typingCaretRef}
              x={wordmark.centers[0] - wordmark.advance / 2}
              y={LINES[0].baseline - wordmark.size * CAP_HEIGHT}
              width={wordmark.advance}
              height={wordmark.size * CAP_HEIGHT}
              fill={palette.ink}
              opacity={0}
            />
          )}

          {/* The cursor that closes the play sits on the tagline's last
              character, so it inverts what is under it the way a terminal's
              block cursor does. */}
          {tagline && (
            <rect
              ref={closingCaretRef}
              x={tagline.centers[tagline.chars.length - 1] - tagline.advance / 2}
              y={LINES[1].baseline - tagline.size * CAP_HEIGHT}
              width={tagline.advance}
              height={tagline.size * CAP_HEIGHT}
              fill="#ffffff"
              opacity={0}
              style={{mixBlendMode: "difference"}}
            />
          )}
        </>
      )}
    </svg>
  );
}
