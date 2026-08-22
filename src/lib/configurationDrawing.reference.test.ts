// Which entry of the occupation a site takes its occupant from, checked
// against CASM's own index converters.
//
// `src/lib/configurationDrawing.ts` works out, for a site it is about to draw,
// which entry of the occupation belongs to it. That entry is CASM's **linear
// site index**, and the browser computes it rather than being told it -- the
// payload sends the occupation as one flat array and nothing in it says how to
// index it. So the arithmetic has to agree with
// `libcasm.configuration.Supercell` exactly, and
// `tools/occupation_index_reference.py` asks CASM what the answer is, so that
// this file holds the browser to CASM's convention rather than to a copy of
// it.
//
// The convention is **sublattice-major**: entry `b * n_unitcells + c`. The
// order `/prim/supercell/` lists the *drawn sites* in is cell-major, because
// it repeats each lattice point over the basis, and conflating the two is the
// mistake this exists to catch. They agree for a prim of one sublattice and
// for a cell of one unit cell, so every case here has more than one of each.
//
// What reading it the wrong way looked like: the right occupants on the wrong
// sites. It is a permutation of the sites, so the composition is untouched and
// the drawing stays a plausible ordering of the right formula -- it is simply
// not the configuration that was asked for, and nothing on screen says so.
// `configurationDrawing.test.ts` says what the answers should be from first
// principles and does not need python; this file says CASM agrees.
//
// Requires python with libcasm-configuration installed, which casm-vis needs
// anyway. Set CASMVIS_PYTHON to choose the interpreter.

import {before, describe, it} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";

import type {PrimGeometryData} from "./primGeometry.ts";
import type {PrimOccupant} from "./primOccupants.ts";
import {makeConfigurationDrawing} from "./configurationDrawing.ts";
import {makeDrawnSites} from "./drawnSites.ts";

const SCRIPT = fileURLToPath(
  new URL("../../tools/occupation_index_reference.py", import.meta.url),
);
const PYTHON = process.env.CASMVIS_PYTHON ?? "python";

interface Case {
  name: string;
  lattice: number[][];
  basis_frac: number[][];
  occ_dof: string[][];
  T: number[][];
}

const BINARY = ["Mg", "Cd"];

// Cells where the two orderings disagree, and disagree differently.
//
// `sheared` is MgCd_o's SCEL4_1_2_2_0_0_0, the cell that caught the earlier
// mistake about the columns of T, and it is here because a sheared cell is
// where the unit cell index order is least guessable. `three_sublattices` is
// here because a basis of three over a volume of two permutes the entries in a
// way that neither swapping nor reversing reproduces -- with two of each, the
// wrong reading is an involution and a test could pass by accident.
const CASES: Case[] = [
  {
    name: "diagonal, two sublattices",
    lattice: [
      [4.0, 0.0, 0.0],
      [0.0, 4.0, 0.0],
      [0.0, 0.0, 4.0],
    ],
    basis_frac: [
      [0.0, 0.0, 0.0],
      [0.5, 0.5, 0.5],
    ],
    occ_dof: [BINARY, BINARY],
    T: [
      [2, 0, 0],
      [0, 1, 0],
      [0, 0, 2],
    ],
  },
  {
    name: "sheared, two sublattices",
    lattice: [
      [4.0, 0.0, 0.0],
      [0.0, 4.0, 0.0],
      [0.0, 0.0, 4.0],
    ],
    basis_frac: [
      [0.0, 0.0, 0.0],
      [0.5, 0.5, 0.5],
    ],
    occ_dof: [BINARY, BINARY],
    T: [
      [1, 1, 0],
      [0, 2, 0],
      [0, 0, 2],
    ],
  },
  {
    name: "three sublattices over two cells",
    lattice: [
      [4.0, 0.0, 0.0],
      [0.7, 3.3, 0.0],
      [0.4, -0.9, 6.1],
    ],
    basis_frac: [
      [0.0, 0.0, 0.0],
      [0.5, 0.0, 0.0],
      [0.0, 0.5, 0.25],
    ],
    occ_dof: [BINARY, BINARY, BINARY],
    T: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 2],
    ],
  },
];

const ATOMIC: Record<string, PrimOccupant> = {
  Mg: {
    name: "Mg",
    chemical_name: "Mg",
    is_atomic: true,
    atoms: [{name: "Mg", coordinate_cart: [0, 0, 0]}],
  },
  Cd: {
    name: "Cd",
    chemical_name: "Cd",
    is_atomic: true,
    atoms: [{name: "Cd", coordinate_cart: [0, 0, 0]}],
  },
};

const ATOM_PARAMS = {
  Mg: {color: "#111111", radius: 1.0},
  Cd: {color: "#222222", radius: 2.0},
};

interface ReferenceCase {
  n_unitcells: number;
  n_sites: number;
  lattice_points: number[][];
  sites: {sublattice: number; unitcell: number[]}[];
}

function geometryFor(c: Case): PrimGeometryData {
  const [a, b, cv] = c.lattice;
  return {
    proj_id: "test",
    lattice_vectors: c.lattice,
    sites: c.basis_frac.map((frac, sublattice) => ({
      sublattice,
      // The payload carries Cartesian coordinates; the case is written in
      // fractional ones because that is how a basis is read.
      coordinate_cart: [0, 1, 2].map(
        (d) => frac[0] * a[d] + frac[1] * b[d] + frac[2] * cv[d],
      ),
      occ_dof: c.occ_dof[sublattice],
      site_name: "s1",
    })),
    species: {},
  } as unknown as PrimGeometryData;
}

describe("the entry of the occupation a site reads, against CASM", () => {
  let reference: ReferenceCase[] = [];

  before(() => {
    const run = spawnSync(PYTHON, [SCRIPT], {
      input: JSON.stringify({cases: CASES}),
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    });

    if (run.error || run.status !== 0) {
      const reason = run.error ? run.error.message : run.stderr;
      assert.fail(
        `Could not run the reference implementation.\n\n` +
          `  ${PYTHON} ${SCRIPT}\n\n` +
          `It needs python with libcasm-configuration installed; set ` +
          `CASMVIS_PYTHON to choose the interpreter.\n\n${reason}`,
      );
    }

    reference = JSON.parse(run.stdout).cases as ReferenceCase[];
    assert.equal(reference.length, CASES.length);
  });

  it("puts each entry on the site CASM's linear site index names", (t) => {
    let checked = 0;

    for (let i = 0; i < CASES.length; i++) {
      const c = CASES[i];
      const {lattice_points, sites, n_sites} = reference[i];
      const geometry = geometryFor(c);

      // One entry at a time, set to Cd against a lattice of Mg. Where the Cd
      // is drawn is where that entry of the occupation was read, and a
      // disagreement names the entry rather than reporting a scrambled array.
      for (let l = 0; l < n_sites; l++) {
        const occupation = new Array(n_sites).fill(0);
        occupation[l] = 1;

        const drawing = makeConfigurationDrawing({
          geometry,
          occupants: ATOMIC,
          atomParams: ATOM_PARAMS,
          occupation,
          configLatticePoints: lattice_points,
          configTransformation: c.T,
          symmetry: null,
          showVacancies: true,
          highlight: null,
          fallbackColor: "#999999",
          fallbackRadius: 1.0,
        });

        const drawn = makeDrawnSites(
          geometry,
          lattice_points,
          null,
          undefined,
          null,
          drawing.expansion,
        );
        assert.equal(drawn.length, n_sites, `${c.name}: every site is drawn`);

        const cd = drawn.filter((d) => d.occupant === "Cd");
        assert.equal(
          cd.length,
          1,
          `${c.name}, entry ${l}: exactly one site holds the Cd`,
        );

        const expected = sites[l];
        assert.equal(
          cd[0].site.sublattice,
          expected.sublattice,
          `${c.name}, entry ${l}: sublattice`,
        );
        assert.deepEqual(
          [...cd[0].cell],
          expected.unitcell,
          `${c.name}, entry ${l}: unit cell`,
        );
        checked += 1;
      }
    }

    t.diagnostic(`${CASES.length} supercells, ${checked} occupation entries`);
  });

  it("walks the block in CASM's linear site index order", () => {
    // The convention is not only what the occupation is in -- it is what the
    // block is drawn in, so that a per-site array from CASM and the spheres on
    // screen are the same sequence. This is the assertion that says so, and it
    // is checked with no expansion at all: it is `makeDrawnSites`' own order,
    // not something a configuration imposes on it.
    for (let i = 0; i < CASES.length; i++) {
      const c = CASES[i];
      const {lattice_points, sites, n_sites} = reference[i];
      const drawn = makeDrawnSites(geometryFor(c), lattice_points);

      assert.equal(drawn.length, n_sites, `${c.name}: every site is drawn once`);
      for (let l = 0; l < n_sites; l++) {
        assert.equal(
          drawn[l].site.sublattice,
          sites[l].sublattice,
          `${c.name}, drawn ${l}: sublattice`,
        );
        assert.deepEqual(
          [...drawn[l].cell],
          sites[l].unitcell,
          `${c.name}, drawn ${l}: unit cell`,
        );
      }
    }
  });

  it("agrees on how many sites the occupation covers", () => {
    for (let i = 0; i < CASES.length; i++) {
      const {n_unitcells, n_sites, lattice_points} = reference[i];
      assert.equal(lattice_points.length, n_unitcells);
      assert.equal(n_sites, n_unitcells * CASES[i].basis_frac.length);
    }
  });
});
