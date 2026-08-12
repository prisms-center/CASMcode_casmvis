"""Evaluate view axes with the Bokeh prim view's own code, for the JS tests.

The view axes math in `src/lib/viewAxes.ts` is a port of the "Projection Axes"
controls of the Bokeh prim view, which live in CASMcode_project as
`casm.project.plot._ViewControl`. This script answers the same questions with
the original: it reads cases on stdin and writes what `ViewControl` makes of
them on stdout, so that `src/lib/viewAxes.reference.test.ts` can hold the port
to the real implementation rather than to a copy of it that would drift.

Input, on stdin::

    {
      "lattices": {"<name>": [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]},
      "cases": [
        {
          "lattice": "<name>",
          "mode": "frac" | "cart" | "miller_bravais",
          "order": "b1, b2" | ... ,
          "first": [...],
          "second": [...]
        }
      ],
      "rotations": [
        {
          "axes": [[b1], [b2], [b3]],
          "about": 1 | 2 | 3,
          "angle": <degrees>
        }
      ]
    }

Lattice vectors are rows, as they are in the prim geometry payload the view is
drawn from. Output, on stdout::

    {
      "casm_project_version": "...",
      "results": [
        {
          "axes": [[b1], [b2], [b3]] | null,
          "shown": [[...], [...], [...]] | null,
          "error": "<message>" | null
        }
      ],
      "rotated": [[[b1], [b2], [b3]]]
    }

Run by the test suite; there is no need to run it by hand.
"""

import importlib.metadata
import json
import sys

import numpy as np

import libcasm.configuration as casmconfig
import libcasm.xtal as xtal
from casm.project.plot._misc import scale_to_int_if_possible
from casm.project.plot._ViewControl import ViewControl


def make_view_control(lattice_rows) -> ViewControl:
    """A ViewControl on a one site prim with the given lattice.

    Only the lattice matters here: it is what carries a direction between
    fractional or Miller-Bravais indices and Cartesian coordinates. The site is
    there because a prim must have one.
    """
    # Rows here, columns in CASM.
    L = np.array(lattice_rows, dtype=float).T
    xtal_prim = xtal.Prim(
        lattice=xtal.Lattice(L),
        coordinate_frac=np.array([[0.0], [0.0], [0.0]]),
        occ_dof=[["A", "B"]],
    )
    return ViewControl(prim=casmconfig.Prim(xtal_prim))


def evaluate(view_control: ViewControl, case: dict) -> dict:
    view_control.projaxes_input_mode = case["mode"]
    view_control.projaxes_input_order = case["order"]
    view_control.projection_first_input = np.array(case["first"], dtype=float)
    view_control.projection_second_input = np.array(case["second"], dtype=float)

    try:
        view_control.set_projection_view_axes()
    except Exception as e:
        # Input no axes can be built from: a first axis of zero length, or a
        # second parallel to it.
        return {"axes": None, "shown": None, "error": str(e)}

    # ViewControl keeps only the two axes its 2-D view draws with. The third
    # is what completes them: the axes it builds are right-handed by
    # construction, whichever two were given.
    b1 = np.array(view_control.projection_v1, dtype=float)
    b2 = np.array(view_control.projection_v2, dtype=float)
    b3 = np.cross(b1, b2)

    # What the "Current axes" display shows: each axis back in the coordinates
    # it was given in, scaled to whole indices where that can be done.
    shown = [
        np.asarray(
            scale_to_int_if_possible(view_control._vector_from_cart(b))
        ).tolist()
        for b in (b1, b2, b3)
    ]

    return {
        "axes": [b1.tolist(), b2.tolist(), b3.tolist()],
        "shown": shown,
        "error": None,
    }


def rotate(view_control: ViewControl, case: dict) -> list:
    """Turn a set of view axes about one of themselves.

    The axis is given in view coordinates -- [1, 0, 0] is b1 -- which is how
    the rotate buttons of the Bokeh view call this.
    """
    # Axes as columns, as `view_basis` has them.
    view_basis = np.array(case["axes"], dtype=float).T
    v_axis = np.zeros((3,))
    v_axis[case["about"] - 1] = 1.0

    view_control.rotate_projection_view_basis(
        v_axis=v_axis,
        view_basis=view_basis,
        angle=case["angle"],
    )

    # As with the axes themselves, only the two the 2-D view draws with are
    # kept; the third is the one that completes them.
    b1 = np.array(view_control.projection_v1, dtype=float)
    b2 = np.array(view_control.projection_v2, dtype=float)
    return [b1.tolist(), b2.tolist(), np.cross(b1, b2).tolist()]


def main() -> int:
    request = json.load(sys.stdin)

    view_controls = {
        name: make_view_control(rows)
        for name, rows in request["lattices"].items()
    }

    results = [
        evaluate(view_controls[case["lattice"]], case) for case in request["cases"]
    ]

    # Turning the axes does not touch the lattice, so any of them will do.
    any_view_control = next(iter(view_controls.values()))
    rotated = [
        rotate(any_view_control, case) for case in request.get("rotations", [])
    ]

    try:
        version = importlib.metadata.version("casm-project")
    except importlib.metadata.PackageNotFoundError:
        version = "unknown"

    json.dump(
        {
            "casm_project_version": version,
            "results": results,
            "rotated": rotated,
        },
        sys.stdout,
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
