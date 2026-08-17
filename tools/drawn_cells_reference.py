"""Convert coordinates with CASM's own code, for the JS tests.

`src/lib/drawnCells.ts` works out which cell each drawn atom is in, and what
its fractional coordinate is, by inverting the cell's vectors in the browser.
CASM answers the same questions -- :func:`libcasm.xtal.cartesian_to_fractional`
and :func:`libcasm.xtal.fractional_within` -- and this script asks it, so that
`src/lib/drawnCells.reference.test.ts` can hold the browser's arithmetic to
CASM's rather than to a copy of it.

The cell an atom is in is the difference between its fractional coordinate and
that coordinate brought within the cell, which is how CASM's own tolerance for
an atom sitting exactly on a face is applied -- the case the browser code has a
tolerance of its own for, and the one worth agreeing about.

Input, on stdin::

    {
      "lattices": {"<name>": [[ax, ay, az], [bx, by, bz], [cx, cy, cz]]},
      "cases": [{"lattice": "<name>", "points": [[x, y, z], ...]}]
    }

Lattice vectors are rows, as the prim geometry payload holds them.

Output, on stdout::

    {"cases": [{"frac": [[f1, f2, f3], ...], "cells": [[i, j, k], ...]}]}

`frac` is each point's fractional coordinate, unwrapped, and `cells` the
integer index of the cell holding it, one per point in the order given.
"""

import json
import sys

import numpy as np

import libcasm.xtal as xtal


def main() -> None:
    request = json.load(sys.stdin)

    lattices = {
        name: xtal.Lattice(np.array(rows, dtype=np.float64).transpose())
        for name, rows in request["lattices"].items()
    }

    cases = []
    for case in request["cases"]:
        lattice = lattices[case["lattice"]]
        points = np.array(case["points"], dtype=np.float64)
        if points.size == 0:
            cases.append({"frac": [], "cells": []})
            continue

        # CASM takes coordinates as the columns of a matrix.
        frac = xtal.cartesian_to_fractional(lattice, points.transpose())
        within = xtal.fractional_within(lattice, frac)
        cells = np.rint(frac - within).astype(int)

        cases.append(
            {
                "frac": [[float(x) for x in column] for column in frac.transpose()],
                "cells": [[int(x) for x in column] for column in cells.transpose()],
            }
        )

    json.dump({"cases": cases}, sys.stdout)


if __name__ == "__main__":
    main()
