// Transforming an integral site coordinate `(b, i, j, k)` by a symmetry
// operation, in integer arithmetic alone.
//
// A Cartesian rotation and translation move an atom to a point that has to be
// matched back against the prim's basis sites to say which one it landed on,
// which is only ever true up to a tolerance. `SiteCoordinateRepData` is CASM's
// own answer to the same question, built once per prim factor group operation
// from the prim's actual sites, so applying it is exact: no matching, no
// tolerance. `CASMcode_configuration`'s
// `test_site_rep_matches_matrix_and_translation` checks that it agrees with
// the Cartesian rotation and translation the same operation carries; what is
// tested here is composing and inverting reps, which the server never does.
//
// Kept clear of the payload module, the same way `cellTranslation.ts` and
// `drawnCells.ts` are, so the arithmetic can be tested on its own.

// The extension is explicit so that `node --test` can resolve this module.
import type {SiteCoordinateRepData} from "./primGeometry.ts";

// The rep of an operation that carries every site to itself: `n` sublattices,
// none of them moved.
export function identitySiteRep(n: number): SiteCoordinateRepData {
  return {
    sublattice_after: [...Array(n).keys()],
    matrix_frac: [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ],
    tau_frac: Array.from({length: n}, () => [0, 0, 0]),
  };
}

// The rep of `second` applied after `first`: one rep standing for the whole
// run, the same way `composeRotations` stands for a run of Cartesian
// rotations.
//
// A site of sublattice `b0` is carried by `first` to
// `(first.sublattice_after[b0], first.matrix_frac @ u0 + first.tau_frac[b0])`,
// and then by `second` to
//
//     b2 = second.sublattice_after[b1]
//     u2 = second.matrix_frac @ u1 + second.tau_frac[b1]
//
// where `b1` and `u1` are that first image. Substituting `u1` and grouping by
// `u0` gives the composed rep: its matrix is the product of the two, and its
// own sublattice map and translations are read off `first`'s image of `b0`,
// exactly as `accumulateTranslation` rotates the translation carried so far
// before adding the next operation's own.
export function composeSiteReps(
  second: SiteCoordinateRepData,
  first: SiteCoordinateRepData,
): SiteCoordinateRepData {
  const M = second.matrix_frac;
  const N = first.matrix_frac;
  const matrix_frac = [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => M[i][0] * N[0][j] + M[i][1] * N[1][j] + M[i][2] * N[2][j]),
  );

  const n = first.sublattice_after.length;
  const sublattice_after = Array.from(
    {length: n},
    (_, b0) => second.sublattice_after[first.sublattice_after[b0]],
  );
  const tau_frac = Array.from({length: n}, (_, b0) => {
    const b1 = first.sublattice_after[b0];
    const u1 = first.tau_frac[b0];
    return [0, 1, 2].map(
      (i) => M[i][0] * u1[0] + M[i][1] * u1[1] + M[i][2] * u1[2] + second.tau_frac[b1][i],
    );
  });

  return {sublattice_after, matrix_frac, tau_frac};
}

// The integer inverse of `matrix_frac`: exact, because `P^-1 R P` for a
// crystal symmetry operation's rotation `R` is unimodular, so its determinant
// is always ±1 and the adjugate divided by it is never a fraction.
function invertMatrixFrac(M: number[][]): number[][] {
  const c00 = M[1][1] * M[2][2] - M[1][2] * M[2][1];
  const c01 = M[1][2] * M[2][0] - M[1][0] * M[2][2];
  const c02 = M[1][0] * M[2][1] - M[1][1] * M[2][0];
  const det = M[0][0] * c00 + M[0][1] * c01 + M[0][2] * c02;
  const adjugate = [
    [c00, M[0][2] * M[2][1] - M[0][1] * M[2][2], M[0][1] * M[1][2] - M[0][2] * M[1][1]],
    [c01, M[0][0] * M[2][2] - M[0][2] * M[2][0], M[0][2] * M[1][0] - M[0][0] * M[1][2]],
    [c02, M[0][1] * M[2][0] - M[0][0] * M[2][1], M[0][0] * M[1][1] - M[0][1] * M[1][0]],
  ];
  return adjugate.map((row) => row.map((x) => x / det));
}

// The rep that undoes `rep`: the operation that carries every site `rep`
// moves back to where it started.
//
// Built from `rep` alone, algebraically, and not read off the prim factor
// group's own entry for the inverse operation -- CASM stores each factor
// group element's translation brought inside the unit cell, so that entry's
// `site_rep` can differ from the exact undo of `rep` by a whole lattice
// translation. `invertOperation` inverts the same way for the same reason.
export function invertSiteRep(rep: SiteCoordinateRepData): SiteCoordinateRepData {
  const matrix_frac = invertMatrixFrac(rep.matrix_frac);
  const n = rep.sublattice_after.length;
  const sublattice_after = Array.from({length: n});
  rep.sublattice_after.forEach((after, before) => {
    sublattice_after[after] = before;
  });
  const tau_frac = (sublattice_after as number[]).map((before) => {
    const tau = rep.tau_frac[before];
    // `+ 0` folds the `-0` a negated zero leaves behind, for a sublattice the
    // operation does not translate.
    return [0, 1, 2].map(
      (i) =>
        -(matrix_frac[i][0] * tau[0] + matrix_frac[i][1] * tau[1] + matrix_frac[i][2] * tau[2]) +
        0,
    );
  });
  return {sublattice_after: sublattice_after as number[], matrix_frac, tau_frac};
}

// Where a site of sublattice `b` and unit cell indices `cell` is carried by
// `rep`: CASM's integral site coordinate `(b', i', j', k')`, read off exactly
// rather than matched back to the prim's basis from a Cartesian point.
export function applySiteRep(
  rep: SiteCoordinateRepData,
  b: number,
  cell: number[],
): {sublattice: number; cell: [number, number, number]} {
  const M = rep.matrix_frac;
  const tau = rep.tau_frac[b];
  return {
    sublattice: rep.sublattice_after[b],
    cell: [0, 1, 2].map(
      (i) => M[i][0] * cell[0] + M[i][1] * cell[1] + M[i][2] * cell[2] + tau[i],
    ) as [number, number, number],
  };
}
