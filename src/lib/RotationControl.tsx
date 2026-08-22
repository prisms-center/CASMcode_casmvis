// Turning the view a step at a time, in a row of its own beneath the drawing.
//
// It was inside the Projection axes section, which meant a section had to be
// opened to turn the view by a known amount -- and the section is eight down a
// rail whose other seven are about what is drawn rather than about where it is
// looked at from. Aiming the camera is wanted at any moment, so it is here, in
// the view's own column, above the line that reads the translation.
//
// Three sections divided by hairlines, which is the whole of the control:
//
//   about what   the basis the axes belong to -- the view's own, or any of
//                the three lattices, or the Cartesian axes
//   which way    a pair of presses per axis, turning the view in the two
//                senses by the step
//   by how much  one field: the arrows step it by a degree, and typing
//                reaches a hundredth of one
//
// Nothing about the crystal moves. This aims the camera, and is not an
// operation applied to the structure -- which is why it sits over the
// translation line and not in it: the two are separate accounts, and the line
// below says how far the *atoms* have been carried.
//
// A plain `<button>` and a plain `<input>` rather than MUI's, as in the bar
// above the drawing: at this size what MUI brings -- a fill, a ripple, a
// minimum width, a floating label, the outlined notch -- is all undone again,
// and the field wants its own arrows in place of the user agent's. What a bare
// element does need is `fontFamily: inherit`, which it does not get by
// default. The one exception is the basis, which is a real `Select`: a menu is
// worth more than the styling it costs.

import {useEffect, useState} from "react";

import Box from "@mui/material/Box";
import MenuItem from "@mui/material/MenuItem";
import Select, {SelectChangeEvent} from "@mui/material/Select";
import Tooltip from "@mui/material/Tooltip";

import {
  CameraOrientationLink,
  viewAxesFromCamera,
} from "./PrimStructureView";
import {usePrimChrome} from "./primViewChrome";
import {
  ROTATION_BASES,
  ROTATION_BASIS_AXIS_LABELS,
  ROTATION_BASIS_LABELS,
  ROTATION_BASIS_SAID,
  RotationBasis,
  RotationLattices,
  rotationBasisAxes,
  rotationBasisReady,
} from "./rotationBasis";
import {
  ROTATION_ANGLE_STEP,
  ViewAxes,
  clampRotationAngle,
  rotateViewAxesAbout,
} from "./viewAxes";

// The height every control in the row takes, and the row's own outline around
// them. A step under the rail's 32px fields: this sits between the drawing and
// the line under it, and the column has only so much to give.
const CONTROL_HEIGHT = 30;
const CONTROL_RADIUS = 6;

// The size the row is read at. Larger than the caps in the bar above the
// drawing, which are small capitals: these are letters standing for axes, and
// `a'` at 11px is a mark rather than a name.
const CONTROL_FONT_SIZE = 13;

// What each part of the row takes across. The basis holds `a', b', c'` with
// room for the chevron; the angle holds `360°` with room for its arrows.
const BASIS_WIDTH = 132;
const ANGLE_WIDTH = 74;

// The letter over each pair of presses. Wide enough for a primed letter, so
// that the three pairs sit at the same spacing whichever basis is chosen.
const AXIS_LABEL_WIDTH = 14;

// Between the three sections, and between the two presses of a pair. The
// larger gap is what divides the row into sections along with the hairlines;
// the smaller keeps a pair together.
const SECTION_GAP = 12;
const PAIR_GAP = 4;

// The turn drawn on a press: a circle open at the top with an arrowhead on the
// open end, anticlockwise or clockwise. Drawn rather than taken from the icon
// set, whose rotate glyphs are a refresh arrow -- a full circle with a barb --
// which reads as "again" and not as "this way round".
function TurnIcon({clockwise, color}: {clockwise: boolean; color: string}) {
  return (
    <svg
      width="15"
      height="15"
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth="1.8"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {clockwise ? (
        <>
          <path d="M17.7 16A7 7 0 1 1 16 6.3" />
          <path d="M21.7 10.3L17.9 3.6L14.2 8.9Z" fill={color} stroke="none" />
        </>
      ) : (
        <>
          <path d="M6.3 16A7 7 0 1 0 8 6.3" />
          <path d="M2.3 10.3L6.1 3.6L9.8 8.9Z" fill={color} stroke="none" />
        </>
      )}
    </svg>
  );
}

// One of the angle field's own arrows.
function StepIcon({up, color}: {up: boolean; color: string}) {
  return (
    <svg
      width="11"
      height="8"
      viewBox="0 0 24 16"
      fill="none"
      stroke={color}
      strokeWidth="2.4"
      aria-hidden="true"
    >
      <path d={up ? "M6 11l6-6 6 6" : "M6 5l6 6 6-6"} />
    </svg>
  );
}

export interface RotationControlProps {
  // The lattices the crystallographic bases name, each as its vectors in rows.
  // A basis whose lattice is not among them cannot be chosen.
  lattices: RotationLattices;

  // Where the view publishes the axes it is looking along. Read at the moment
  // a press happens rather than followed: a step is a step from what is on
  // screen, and nothing here is drawn from the camera between presses.
  link: CameraOrientationLink;

  // Hand new axes to the view. A new object each time, so that the view aims
  // again even at axes it has been given before.
  onApply: (axes: ViewAxes) => void;

  // Whether the view is there to be turned at all.
  disabled?: boolean;

  // What the row is set to, which the page keeps so that the settings text can
  // carry it.
  basis: RotationBasis;
  onBasisChange: (basis: RotationBasis) => void;
  angle: number;
  onAngleChange: (angle: number) => void;
}

export default function RotationControl({
  lattices,
  link,
  onApply,
  disabled = false,
  basis,
  onBasisChange,
  angle,
  onAngleChange,
}: RotationControlProps) {
  const chrome = usePrimChrome();

  // The angle as it stands in the box, which is not the angle: "1." and "0"
  // are on the way to something and are not turned by. What is reported up is
  // the parse of it, brought within bounds.
  const [angleText, setAngleText] = useState(() => String(angle));

  // Taken back when the angle is set from somewhere else -- a state pasted in,
  // or the arrows -- and left alone while it is being typed here: what is in
  // the box already parses to the angle that was reported, so only a value
  // that is not that one is news.
  useEffect(() => {
    setAngleText((typed) =>
      clampRotationAngle(Number(typed)) === angle ? typed : String(angle),
    );
  }, [angle]);

  // A basis whose lattice has not arrived cannot be chosen, and one that goes
  // away under a supercell being typed takes the row back to the view's own
  // axes rather than leaving it set to a basis it cannot turn about.
  const ready = rotationBasisReady(basis, lattices);
  useEffect(() => {
    if (!ready) {
      onBasisChange("view");
    }
  }, [ready, onBasisChange]);

  const labels = ROTATION_BASIS_AXIS_LABELS[basis];

  // Turn the view a step about one of the three axes.
  //
  // Always from the axes the camera has now, so a step is a step from what is
  // on screen: the mouse turns the view between presses, and a step taken from
  // where the last one left off would jump.
  const rotate = (index: number, sign: number) => {
    const current = viewAxesFromCamera(link.quaternion);
    const about = rotationBasisAxes(basis, lattices, current);
    if (about === null) {
      return;
    }
    const turned = rotateViewAxesAbout(current, about[index], sign * angle);
    if (turned !== null) {
      onApply(turned);
    }
  };

  const step = (up: boolean) => {
    onAngleChange(
      clampRotationAngle(angle + (up ? 1 : -1) * ROTATION_ANGLE_STEP),
    );
  };

  const hairline = (
    <Box
      sx={{width: "1px", height: CONTROL_HEIGHT - 4, backgroundColor: chrome.railBorder}}
    />
  );

  // The shape of a press and of the angle's box: flat, outlined, and the same
  // height as the basis beside them.
  const boxedSx = {
    height: CONTROL_HEIGHT,
    border: `1px solid ${chrome.capBorder}`,
    borderRadius: `${CONTROL_RADIUS}px`,
    backgroundColor: "transparent",
    boxSizing: "border-box",
  };

  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: `${SECTION_GAP}px`,
        border: `1px solid ${chrome.capBorder}`,
        borderRadius: `${CONTROL_RADIUS}px`,
        padding: "7px 12px",
        // Faded whole rather than press by press: with no drawing there is
        // nothing for any of it to turn.
        opacity: disabled ? 0.5 : 1,
      }}
    >
      {/* 1 - About what. */}
      <Tooltip title="What the view turns about" placement="top">
        <Select
          value={basis}
          onChange={(event: SelectChangeEvent<string>) =>
            onBasisChange(event.target.value as RotationBasis)
          }
          disabled={disabled}
          inputProps={{"aria-label": "what the view turns about"}}
          sx={{
            width: BASIS_WIDTH,
            height: CONTROL_HEIGHT,
            fontFamily: "inherit",
            fontSize: CONTROL_FONT_SIZE,
            color: chrome.capInk,
            // The corner every box in the row takes. MUI's own is a step
            // tighter, and a select beside six presses is where that shows.
            borderRadius: `${CONTROL_RADIUS}px`,
            "& .MuiSelect-select": {paddingLeft: "9px", paddingY: 0},
            "& .MuiOutlinedInput-notchedOutline": {
              borderColor: chrome.capBorder,
            },
            "&:hover .MuiOutlinedInput-notchedOutline": {
              borderColor: chrome.capBorder,
            },
            "& .MuiSelect-icon": {color: chrome.value},
          }}
        >
          {ROTATION_BASES.map((key) => (
            <MenuItem
              key={key}
              value={key}
              disabled={!rotationBasisReady(key, lattices)}
              sx={{fontSize: CONTROL_FONT_SIZE}}
            >
              {ROTATION_BASIS_LABELS[key]}
            </MenuItem>
          ))}
        </Select>
      </Tooltip>

      {hairline}

      {/* 2 - Which way: a pair per axis, in the two senses. */}
      {[0, 1, 2].map((index) => (
        <Box
          key={index}
          sx={{display: "flex", alignItems: "center", gap: `${PAIR_GAP}px`}}
        >
          <Box
            component="span"
            sx={{
              width: AXIS_LABEL_WIDTH,
              fontSize: CONTROL_FONT_SIZE,
              fontWeight: 500,
              color: "text.primary",
            }}
          >
            {labels[index]}
          </Box>
          {[-1, 1].map((sign) => (
            <Tooltip
              key={sign}
              title={`Turn the view ${sign < 0 ? "anticlockwise" : "clockwise"} about ${labels[index]}, seen from its tip`}
              placement="top"
            >
              {/* A span, so the tooltip still has something to hang on when
                  the press below it is disabled. */}
              <span>
                <Box
                  component="button"
                  type="button"
                  onClick={() => rotate(index, sign)}
                  disabled={disabled}
                  aria-label={
                    `turn the view ${sign < 0 ? "anticlockwise" : "clockwise"} ` +
                    `about ${labels[index]} of ${ROTATION_BASIS_SAID[basis]}`
                  }
                  sx={{
                    ...boxedSx,
                    width: CONTROL_HEIGHT,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 0,
                    cursor: disabled ? "default" : "pointer",
                    "&:hover": {
                      backgroundColor: disabled ? "transparent" : chrome.capHover,
                    },
                  }}
                >
                  <TurnIcon clockwise={sign > 0} color={chrome.capInk} />
                </Box>
              </span>
            </Tooltip>
          ))}
        </Box>
      ))}

      {hairline}

      {/* 3 - By how much. The arrows are the control's own: the user agent's
          would step by whatever `step` says, and this field wants a degree a
          press from a value that may be a hundredth of one. */}
      <Tooltip
        title="How far one press turns the view. The arrows step a degree; type for less"
        placement="top"
      >
        <Box
          sx={{
            ...boxedSx,
            width: ANGLE_WIDTH,
            display: "flex",
            alignItems: "center",
            padding: "0 5px 0 9px",
          }}
        >
          {/* The field is only as wide as what is in it, so that the degree
              sign follows the digits rather than standing off them at a fixed
              place -- `10 °` is two things and `10°` is one. The face is
              monospaced, which is what makes `ch` exact; six of them is what
              the box holds before the number has to scroll within it. */}
          <Box
            component="input"
            type="number"
            inputMode="decimal"
            step="any"
            value={angleText}
            disabled={disabled}
            aria-label="how far one press turns the view, in degrees"
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
              setAngleText(event.target.value);
              const typed = Number(event.target.value);
              if (event.target.value.trim() !== "" && Number.isFinite(typed)) {
                onAngleChange(clampRotationAngle(typed));
              }
            }}
            // What was typed is written back as what is turned by: a box left
            // empty, or holding more decimals than are kept, would otherwise
            // stand for an angle it does not name.
            onBlur={() => setAngleText(String(angle))}
            onKeyDown={(event: React.KeyboardEvent<HTMLInputElement>) => {
              if (event.key === "ArrowUp" || event.key === "ArrowDown") {
                event.preventDefault();
                step(event.key === "ArrowUp");
              }
            }}
            sx={{
              width: `${Math.min(6, Math.max(2, angleText.length))}ch`,
              height: "100%",
              border: "none",
              outline: "none",
              backgroundColor: "transparent",
              fontFamily: "inherit",
              fontSize: CONTROL_FONT_SIZE,
              color: "text.primary",
              padding: 0,
              // The user agent's own arrows, in place of which this draws its
              // own beside the number.
              "&::-webkit-outer-spin-button, &::-webkit-inner-spin-button": {
                WebkitAppearance: "none",
                margin: 0,
              },
              MozAppearance: "textfield",
            }}
          />
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              fontSize: CONTROL_FONT_SIZE,
              color: chrome.capInk,
              // Whatever is left over goes between the angle and its arrows,
              // which keeps the arrows on the edge the chevron of the basis is
              // on at the other end of the row.
              flexGrow: 1,
            }}
          >
            °
          </Box>
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              gap: "1px",
            }}
          >
            {[true, false].map((up) => (
              <Box
                key={String(up)}
                component="button"
                type="button"
                tabIndex={-1}
                onClick={() => step(up)}
                disabled={disabled}
                aria-label={`${up ? "more" : "less"} by a degree`}
                sx={{
                  display: "flex",
                  border: "none",
                  padding: 0,
                  backgroundColor: "transparent",
                  cursor: disabled ? "default" : "pointer",
                }}
              >
                <StepIcon up={up} color={chrome.chevron} />
              </Box>
            ))}
          </Box>
        </Box>
      </Tooltip>
    </Box>
  );
}
