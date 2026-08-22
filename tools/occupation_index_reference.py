"""Name every site of a supercell with CASM's own index converters, for the JS tests.

`src/lib/configurationDrawing.ts` reads a configuration's occupation by working
out, for a site the browser is about to draw, which entry of the occupation
belongs to it. That entry is CASM's **linear site index**, and the browser
computes it rather than being told it -- so the convention has to agree with
:class:`libcasm.configuration.Supercell` exactly, and this script asks CASM
what it is so that `configurationDrawing.reference.test.ts` can hold the
browser's arithmetic to CASM's rather than to a copy of it.

Two orderings are in play and they are not the same one:

- :attr:`~libcasm.configuration.Supercell.site_index_converter` orders sites
  **sublattice-major**, which is what an occupation is indexed by.
- ``/prim/supercell/`` lists the *drawn* sites cell-major, repeating each
  lattice point over the basis.

They coincide for a prim of one sublattice and for a cell of one unit cell,
which is why reading one as the other survives most cases. The cases below all
have more than one of each.

Input, on stdin::

    {
      "cases": [
        {
          "lattice": [[ax, ay, az], [bx, by, bz], [cx, cy, cz]],
          "basis_frac": [[f1, f2, f3], ...],
          "occ_dof": [["Mg", "Cd"], ...],
          "T": [[...], [...], [...]]
        }
      ]
    }

Lattice vectors are rows, as the prim geometry payload holds them, and ``T`` is
by rows too, as ``/prim/supercell/`` sends it.

Output, on stdout::

    {
      "cases": [
        {
          "n_unitcells": N,
          "n_sites": M,
          "lattice_points": [[i, j, k], ...],
          "sites": [{"sublattice": b, "unitcell": [i, j, k]}, ...]
        }
      ]
    }

``lattice_points`` is in unit cell index order, which is the order
``/prim/supercell/`` returns them in and so the order the browser indexes cells
by. ``sites`` is in **linear site index** order: entry ``l`` says which
sublattice and which unit cell CASM's own converter puts that entry of the
occupation on.
"""

import json
import sys

import numpy as np

import libcasm.configuration as casmconfig
import libcasm.xtal as xtal


def main() -> None:
    request = json.load(sys.stdin)

    cases = []
    for case in request["cases"]:
        # CASM takes lattice vectors as columns and basis coordinates as
        # columns; the payload holds both as rows.
        lattice = xtal.Lattice(
            np.array(case["lattice"], dtype=np.float64).transpose()
        )
        basis_frac = np.array(case["basis_frac"], dtype=np.float64).transpose()

        prim = casmconfig.Prim(
            xtal.Prim(
                lattice=lattice,
                coordinate_frac=basis_frac,
                occ_dof=case["occ_dof"],
            )
        )
        T = np.array(case["T"], dtype=int)
        supercell = casmconfig.Supercell(prim, T)

        unitcells = supercell.unitcell_index_converter
        sites = supercell.site_index_converter

        lattice_points = [
            [int(x) for x in unitcells.unitcell(c)]
            for c in range(supercell.n_unitcells)
        ]

        site_info = []
        for l in range(supercell.n_sites):
            coordinate = sites.integral_site_coordinate(l)
            site_info.append(
                {
                    "sublattice": int(coordinate.sublattice()),
                    "unitcell": [int(x) for x in coordinate.unitcell()],
                }
            )

        cases.append(
            {
                "n_unitcells": int(supercell.n_unitcells),
                "n_sites": int(supercell.n_sites),
                "lattice_points": lattice_points,
                "sites": site_info,
            }
        )

    json.dump({"cases": cases}, sys.stdout)


if __name__ == "__main__":
    main()
