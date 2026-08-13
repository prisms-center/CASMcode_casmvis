// The CASM wordmark, drawn rather than imported, so that the landing page can
// play the intro: the mark arrives in Helvetica, as the printed logo is set,
// and a glitch sweeps across it converting the type to the site's Roboto Mono.
//
// The logo files cannot do this. `logo.svg` does have live <text>, but
// `logo_dark_outline.svg` carries the same words as <path> outlines, and an
// <img> puts either of them out of reach of the DOM in any case. Drawing the
// mark here gives one component for both themes instead of two hand-maintained
// files, and type that can be set at run time.
//
// The lattice is transcribed from `logo.svg` -- same viewBox, same coordinates
// -- with the palette from `logo_dark_outline.svg` for dark mode, which
// recolors navy to lime and gold to teal.
//
// Every character is its own <text> element, in both the playing and the
// resting state, so that the two share one geometry and the wordmark cannot
// shift when the play ends. That makes the mark a picture as far as assistive
// technology is concerned, which is what `role` and `aria-label` say.

import {useCallback, useEffect, useId, useMemo, useRef, useState} from "react";

import {useColorMode} from "../ColorModeContext";
import {
  INTRO,
  charStateAt,
  chromaAt,
  circleDropout,
  cursorVisible,
  evenCenters,
  fitFontSize,
  jitterAt,
  makeFlashes,
  makeSlices,
  scanlineOpacity,
  scrambleGlyph,
  sweepX,
} from "./glitch";

export const VIEW_WIDTH = 564.44;
export const VIEW_HEIGHT = 189.58;

const TAGLINE = "A Clusters Approach to Statistical Mechanics";

interface LineSpec {
  text: string;

  // Left edge of the line's advance box, and its baseline, as the printed
  // logo sets them.
  x: number;
  baseline: number;

  // The size the printed logo sets the line in Helvetica. The monospace size
  // is measured from it rather than given.
  size: number;
}

const LINES: LineSpec[] = [
  {text: "CASM", x: 122.04, baseline: 134.14, size: 156.16},
  {text: TAGLINE, x: 0.67, baseline: 170.04, size: 28.58},
];

// The printed logo asks for Helvetica Light; the site is set in the Roboto
// Mono it loads from Typekit, the same stack the MUI theme names.
const HELVETICA = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const HELVETICA_WEIGHT = 300;
const MONO = '"roboto-mono", ui-monospace, SFMono-Regular, Menlo, monospace';
const MONO_WEIGHT = 400;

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

  // Character centers in each font. They differ: the two fonts set the same
  // line differently, and a character slides from one to the other as it
  // converts.
  helveticaCenters: number[];
  monoCenters: number[];

  monoSize: number;

  // The Helvetica line's advance width, which the monospace line is made to
  // fill exactly -- so the mark's footprint never changes and nothing on the
  // page moves when the type does.
  width: number;
}

function measureLine(helvetica: SVGTextElement, mono: SVGTextElement, spec: LineSpec): LineLayout {
  const chars = Array.from(spec.text);
  const n = chars.length;
  const width = helvetica.getComputedTextLength();
  const starts = chars.map((_, i) => helvetica.getStartPositionOfChar(i).x);
  const helveticaCenters = starts.map(
    (start, i) => (start + (i + 1 < n ? starts[i + 1] : spec.x + width)) / 2,
  );

  return {
    chars,
    helveticaCenters,
    monoCenters: evenCenters(spec.x, width, n),
    monoSize: fitFontSize(spec.size, mono.getComputedTextLength(), width),
    width,
  };
}

// Whether the intro has run yet in this page load.
//
// A module-level flag, and deliberately so: it is exactly the distinction
// wanted. Returning to the landing page from inside the site is quiet, because
// the router never left the page and this module was never re-evaluated, while
// a refresh loads the page afresh and plays the intro again.
let introPlayed = false;

// Anyone who has asked for less motion never sees it.
export function shouldPlayIntro(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  return !introPlayed;
}

interface CasmWordmarkProps {
  width?: number;

  // Play the takeover once the type has been measured, then call
  // `onIntroDone`. When false the wordmark simply rests in its monospace form.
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

  // Which font React draws the wordmark in. An intro has to start from the
  // printed logo's Helvetica -- drawing it in monospace and letting the first
  // animation frame correct it would show the answer before the question --
  // and a play leaves it converted.
  const [converted, setConverted] = useState(!intro);

  // One seed per play, so that a replay is not a repeat of the same accidents.
  // It is state rather than a local, since the bands the slices are clipped to
  // are rendered while their timing is animated.
  const [playSeed, setPlaySeed] = useState(() => Math.floor(Math.random() * 0x7fffffff));

  const measureRefs = useRef<(SVGTextElement | null)[]>([]);
  const charRefs = useRef<(SVGTextElement | null)[][]>(LINES.map(() => []));
  const markRef = useRef<SVGGElement>(null);
  const mainRef = useRef<SVGUseElement>(null);
  const invertedRef = useRef<SVGUseElement>(null);
  const sliceRefs = useRef<(SVGUseElement | null)[]>([]);
  const scanRef = useRef<SVGRectElement>(null);
  const beamRef = useRef<SVGGElement>(null);
  const caretRef = useRef<SVGRectElement>(null);
  const siteRefs = useRef<(SVGCircleElement | null)[]>([]);

  const onIntroDoneRef = useRef(onIntroDone);
  onIntroDoneRef.current = onIntroDone;

  // Measure once the fonts are in hand. Measuring before they load reads the
  // fallback's metrics, and every position in the mark is derived from them.
  useEffect(() => {
    let cancelled = false;

    const measure = () => {
      if (cancelled) return;
      const elements = measureRefs.current;
      if (elements.length < 2 * LINES.length || elements.some((el) => !el)) return;
      setLayout(
        LINES.map((spec, i) =>
          measureLine(elements[2 * i] as SVGTextElement, elements[2 * i + 1] as SVGTextElement, spec),
        ),
      );
    };

    const fonts = document.fonts;
    if (!fonts) {
      measure();
      return;
    }

    // Loading them explicitly matters: a font that is declared but not yet
    // used is not fetched, and `fonts.ready` can resolve before the request
    // for it has even gone out.
    Promise.all([
      fonts.load(`${MONO_WEIGHT} ${LINES[0].size}px "roboto-mono"`),
      fonts.load(`${HELVETICA_WEIGHT} ${LINES[0].size}px "Helvetica Neue"`),
    ])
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
    const flashes = makeFlashes(seed);

    // What each character was last set to, so that a character that is not
    // changing costs nothing: only the band under the sweep edge is written.
    const drawn = LINES.map((_, i) =>
      layout[i].chars.map(() => ({phase: "", x: NaN, text: ""})),
    );

    const draw = (t: number) => {
      const edge = sweepX(t, 0, VIEW_WIDTH);

      LINES.forEach((spec, li) => {
        const line = layout[li];
        line.chars.forEach((ch, i) => {
          const element = charRefs.current[li][i];
          if (!element) return;

          const state = charStateAt(edge, line.helveticaCenters[i], INTRO.leadX);
          const was = drawn[li][i];

          if (state.phase !== was.phase) {
            const helvetica = state.phase === "helvetica";
            element.style.fontFamily = helvetica ? HELVETICA : MONO;
            element.style.fontWeight = String(helvetica ? HELVETICA_WEIGHT : MONO_WEIGHT);
            element.style.fontSize = `${helvetica ? spec.size : line.monoSize}px`;
            was.phase = state.phase;
          }

          const x =
            state.phase === "scrambling"
              ? line.helveticaCenters[i] + (line.monoCenters[i] - line.helveticaCenters[i]) * state.slide
              : state.phase === "mono"
                ? line.monoCenters[i]
                : line.helveticaCenters[i];
          if (x !== was.x) {
            element.setAttribute("x", x.toFixed(2));
            was.x = x;
          }

          const text =
            state.phase === "scrambling"
              ? scrambleGlyph(seed, li * 97 + i, t, INTRO.rollMs)
              : ch;
          if (text !== was.text) {
            element.textContent = text;
            was.text = text;
          }
        });
      });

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

      // Going negative, rather than flashing the frame, so that nothing on the
      // page ever goes white.
      const inverted = flashes.some((flash) => t >= flash.t0 && t < flash.t1);
      if (mainRef.current) mainRef.current.style.opacity = inverted ? "0" : "1";
      if (invertedRef.current) invertedRef.current.style.opacity = inverted ? "1" : "0";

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

      if (caretRef.current) caretRef.current.style.opacity = cursorVisible(t) ? "1" : "0";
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
      setConverted(true);
      setPlaying(false);
      onIntroDoneRef.current?.();
    });

    return () => cancelAnimationFrame(frame);
  }, [playing, layout, playSeed, palette.chromaA, palette.chromaB]);

  const tagline = layout ? layout[1] : null;
  const caretAdvance = tagline ? tagline.width / tagline.chars.length : 0;
  const caretHeight = tagline ? tagline.monoSize * 0.72 : 0;

  // The bands are rendered as clip paths and their timing is animated, so both
  // sides have to be reading the same play.
  const sliceBands = useMemo(() => makeSlices(playSeed, VIEW_HEIGHT), [playSeed]);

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
                    x={converted ? layout[li].monoCenters[i] : layout[li].helveticaCenters[i]}
                    y={spec.baseline}
                    textAnchor="middle"
                    fill={palette.ink}
                    style={{
                      fontFamily: converted ? MONO : HELVETICA,
                      fontWeight: converted ? MONO_WEIGHT : HELVETICA_WEIGHT,
                      fontSize: `${converted ? layout[li].monoSize : spec.size}px`,
                    }}
                  >
                    {ch}
                  </text>
                ))}
              </g>
            ))}
        </g>
      </defs>

      {/* Measured, then discarded: the type as the printed logo sets it, and
          the same lines in monospace at the same nominal size. */}
      {!layout &&
        LINES.map((spec, i) => (
          <g key={i} opacity={0} aria-hidden="true">
            <text
              ref={(el) => {
                measureRefs.current[2 * i] = el;
              }}
              x={spec.x}
              y={spec.baseline}
              style={{fontFamily: HELVETICA, fontWeight: HELVETICA_WEIGHT, fontSize: `${spec.size}px`}}
            >
              {spec.text}
            </text>
            <text
              ref={(el) => {
                measureRefs.current[2 * i + 1] = el;
              }}
              x={spec.x}
              y={spec.baseline}
              style={{fontFamily: MONO, fontWeight: MONO_WEIGHT, fontSize: `${spec.size}px`}}
            >
              {spec.text}
            </text>
          </g>
        ))}

      <use ref={mainRef} href={`#${uid}-mark`} />

      {playing && (
        <>
          <use ref={invertedRef} href={`#${uid}-mark`} opacity={0} style={{filter: "invert(1)"}} />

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

          {tagline && (
            <rect
              ref={caretRef}
              x={LINES[1].x + tagline.width - caretAdvance}
              y={LINES[1].baseline - caretHeight}
              width={caretAdvance}
              height={caretHeight}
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
