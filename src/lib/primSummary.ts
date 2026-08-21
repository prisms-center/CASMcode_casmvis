// What the Summary block at the head of the settings rail says.
//
// The block never closes, and what it holds is what *follows* from the
// settings rather than what is set: the three lattices the drawing is built
// from -- prim, unit cell, supercell -- the transformations between them, and
// the symmetry each one has. The settings below it are where those are
// changed; this is where they are read.
//
// Kept apart from the drawing, as `sectionValues.ts` and `primViewChips.ts`
// are, so that the wording and the arithmetic can be read and tested without
// three.js coming with them, and it follows the same rules those do: lower
// case except for what is a proper name in the crystal, a comma between two
// readings of one thing, and a number that has a unit carries it.
//
// One rule is this file's own. **A cell that is the same as the one before it
// is not written again, and neither is the identity that relates them.** The
// design notes state it for the case that reaches it most often -- prim ->
// unit is the identity, so the UNIT row, `P->U` and `U->S` all go -- and the
// same argument covers the other end: with `Mult.` at 1 the supercell *is* the
// unit cell, and a SUPER row repeating UNIT is worth no more than a UNIT row
// repeating PRIM. What survives a collapse is the outermost naming of it, so
// the matrix that is left is `P->S` however the middle disappeared.

// A 3x3 integer matrix, by its rows, as CASM writes a transformation matrix.
export type Matrix3 = number[][];

// The Bravais system of a lattice, which decides which of its six parameters
// are free and which the symmetry has already fixed. Named as CASM and spglib
// name them, in the order the design notes list them.
export type BravaisSystem =
  | "cubic"
  | "tetragonal"
  | "hexagonal"
  | "rhombohedral"
  | "orthorhombic"
  | "monoclinic"
  | "triclinic";

// The six parameters of a lattice: three lengths in Angstroms and three
// angles in degrees.
export interface LatticeParameters {
  a: number;
  b: number;
  c: number;
  alpha: number;
  beta: number;
  gamma: number;
}

// Which parameters each system leaves free. The rest are not written: a cubic
// lattice whose row read `a = 2.45 Å, b = 2.45 Å, c = 2.45 Å, α = 90.00°, ...`
// would spend five readings saying what one reading and the point group
// beside it already say.
export const BRAVAIS_FREE: Record<BravaisSystem, (keyof LatticeParameters)[]> = {
  cubic: ["a"],
  tetragonal: ["a", "c"],
  hexagonal: ["a", "c"],
  rhombohedral: ["a", "alpha"],
  orthorhombic: ["a", "b", "c"],
  monoclinic: ["a", "b", "c", "beta"],
  triclinic: ["a", "b", "c", "alpha", "beta", "gamma"],
};

// What each parameter is called. The Greek letters are in the face -- Roboto
// Mono carries them in its `greek` subset, which the app loads with the rest.
const PARAMETER_LABELS: Record<keyof LatticeParameters, string> = {
  a: "a",
  b: "b",
  c: "c",
  alpha: "α",
  beta: "β",
  gamma: "γ",
};

// How precisely a parameter is written. Lengths to three places, as every
// other coordinate this viewer prints is; angles to two, since the third
// place of a degree is below what any of this is drawn to.
const LENGTH_DIGITS = 3;
const ANGLE_DIGITS = 2;

// What is known about the symmetry of one cell.
//
// Every field can be missing, and each falls back to the next: the space group
// symbol is what the row wants, the point group is what it says when spglib
// declines to name the space group, and the size of the factor group is what
// is left when neither has arrived. Nothing here is worked out in the browser
// -- naming a group is spglib's answer to give -- so all of it is null until
// the symmetry route has answered.
export interface CellSymmetry {
  // The Hermann-Mauguin symbol of the cell's factor group, as spglib writes
  // it -- `Fm-3m`, in ASCII. How an overbar is to be written in a space group
  // symbol is still under review in the design notes, so nothing here
  // converts it.
  spaceGroup: string | null;

  // Its International Tables number, written beside the symbol.
  spaceGroupNumber: number | null;

  // The crystal point group of that factor group, in the same notation.
  pointGroup: string | null;

  // How many operations are in the cell's factor group. This one *is*
  // computable in the browser -- it is the operations of the prim factor group
  // that leave the cell's lattice invariant, which is a test on `T` alone --
  // so it is the first of these to be filled in.
  ops: number | null;
}

// Everything the block needs that the browser cannot work out for itself.
export interface PrimSymmetry {
  // The point group of the prim *lattice*, which is a larger group than the
  // prim's own crystal point group whenever the basis has less symmetry than
  // the lattice it sits on. It is what the PRIM LATTICE row reads, because
  // that row is about the lattice and not about the crystal.
  latticePointGroup: string | null;

  // Which parameters of that lattice are free.
  system: BravaisSystem | null;

  prim: CellSymmetry | null;
  unit: CellSymmetry | null;
  super: CellSymmetry | null;
}

// One row naming a cell: what it is on the left, what it is on the right.
export interface SummaryCellRow {
  level: string;
  value: string;
  aside: string;
}

// One row carrying a transformation: the matrix, and how many cells of the one
// it comes from make up the one it goes to.
export interface SummaryTransform {
  level: string;
  matrix: Matrix3;
  ratio: string;
}

export interface PrimSummary {
  cells: SummaryCellRow[];
  transforms: SummaryTransform[];

  // What the OPS row says, or null while nothing has said. Always about the
  // supercell's factor group, including when the supercell is the prim and the
  // SUPER row itself has collapsed away.
  ops: string | null;
}

export interface PrimSummaryInput {
  // The prim's lattice vectors, each in Cartesian coordinates, as the rows --
  // `PrimGeometryData.lattice_vectors`. Null before the prim has arrived.
  latticeVectors: number[][] | null;

  // `T_unit`, the matrix in the Supercell settings.
  primToUnit: Matrix3;

  // `M`, which multiplies the unit cell into the supercell drawn. A scalar
  // `Mult.` today, so a multiple of the identity; a full matrix once the
  // redesigned Supercell settings can set one.
  unitToSuper: Matrix3;

  symmetry: PrimSymmetry | null;
}

// The lengths and angles of a lattice, from its vectors.
export function latticeParameters(vectors: number[][]): LatticeParameters {
  const [va, vb, vc] = vectors;
  return {
    a: norm(va),
    b: norm(vb),
    c: norm(vc),
    alpha: angleBetween(vb, vc),
    beta: angleBetween(vc, va),
    gamma: angleBetween(va, vb),
  };
}

// The PRIM LATTICE row's value: the parameters the Bravais system leaves free.
//
// Until the system is known nothing can be claimed to be fixed, so all six are
// written -- which is what a triclinic lattice would say anyway, and is never
// a lie about a lattice of higher symmetry, only more than it needs.
export function latticeValue(
  parameters: LatticeParameters | null,
  system: BravaisSystem | null,
): string {
  if (parameters === null) {
    return "";
  }
  return (BRAVAIS_FREE[system ?? "triclinic"])
    .map((key) => {
      const isAngle = key === "alpha" || key === "beta" || key === "gamma";
      const digits = isAngle ? ANGLE_DIGITS : LENGTH_DIGITS;
      const unit = isAngle ? "°" : " Å";
      return `${PARAMETER_LABELS[key]} = ${parameters[key].toFixed(digits)}${unit}`;
    })
    .join(", ");
}

// What a cell row says, from what is known of that cell's symmetry.
//
// The two columns are one reading each, and they slide: with the space group
// named it and the point group are what is worth saying, and the count of
// operations is not -- the group has a name, and its size follows from the
// name. It is only when there is no name that the count is the most that can
// be said.
export function cellSymmetryReadings(symmetry: CellSymmetry | null): {
  value: string;
  aside: string;
} {
  if (symmetry === null) {
    return {value: "", aside: ""};
  }
  const {spaceGroup, spaceGroupNumber, pointGroup, ops} = symmetry;
  const count = ops === null ? "" : opsCount(ops);

  if (spaceGroup !== null) {
    const number = spaceGroupNumber === null ? "" : ` (${spaceGroupNumber})`;
    return {value: `${spaceGroup}${number}`, aside: pointGroup ?? count};
  }
  if (pointGroup !== null) {
    return {value: pointGroup, aside: count};
  }
  return {value: count, aside: ""};
}

// A bare count of operations. The noun is spelled short because it is read
// beside a symbol and not in a sentence; the OPS row, which is a sentence,
// says it in full.
export function opsCount(ops: number): string {
  return `${ops} ops`;
}

// What the OPS row says.
export function opsValue(symmetry: PrimSymmetry | null): string | null {
  const ops = symmetry?.super?.ops;
  return ops === null || ops === undefined
    ? null
    : `${ops} in the supercell factor group`;
}

// `N x / y` -- "N x per y" -- which names both cells and reads the same on a
// row, on a closed section, and in a chip.
export function volumeRatio(n: number, of: string, per: string): string {
  return `${n} ${of} / ${per}`;
}

// Which cells the block names, and which transformations it draws.
//
// See the rule at the head of this file: a cell equal to the one before it is
// not named twice, and the identity relating them is not drawn. What is left
// is labelled by the outermost pair it still spans, so a collapsed chain reads
// `P->S` and never `U->S`.
export function summaryChain(
  primToUnit: Matrix3,
  unitToSuper: Matrix3,
): {cells: ("unit" | "super")[]; transforms: SummaryTransform[]} {
  const unitIsPrim = isIdentity(primToUnit);
  const superIsUnit = isIdentity(unitToSuper);
  const primToSuper = multiply(primToUnit, unitToSuper);

  // Every cell the same: the prim is what is drawn, and there is nothing
  // between it and itself to write down.
  if (unitIsPrim && superIsUnit) {
    return {cells: [], transforms: []};
  }

  // Two cells, whichever end collapsed. The one that is left is named SUPER
  // and reached by `P->S`, because that is the outermost naming of it and the
  // supercell is what is on screen: a middle cell is worth a row only while it
  // is genuinely in the middle.
  if (unitIsPrim || superIsUnit) {
    return {
      cells: ["super"],
      transforms: [transform("P→S", primToSuper, "prim", "super")],
    };
  }

  return {
    cells: ["unit", "super"],
    transforms: [
      transform("P→U", primToUnit, "prim", "unit"),
      transform("U→S", unitToSuper, "unit", "super"),
      transform("P→S", primToSuper, "prim", "super"),
    ],
  };
}

function transform(
  level: string,
  matrix: Matrix3,
  of: string,
  per: string,
): SummaryTransform {
  return {level, matrix, ratio: volumeRatio(volume(matrix), of, per)};
}

// The whole block: every row it draws, in the order it draws them.
export function primSummary(input: PrimSummaryInput): PrimSummary {
  const {latticeVectors, primToUnit, unitToSuper, symmetry} = input;
  const {cells, transforms} = summaryChain(primToUnit, unitToSuper);

  const rows: SummaryCellRow[] = [
    {
      level: "PRIM LATTICE",
      value: latticeValue(
        latticeVectors === null ? null : latticeParameters(latticeVectors),
        symmetry?.system ?? null,
      ),
      aside: symmetry?.latticePointGroup ?? "",
    },
    {level: "PRIM", ...cellSymmetryReadings(symmetry?.prim ?? null)},
  ];
  if (cells.includes("unit")) {
    rows.push({level: "UNIT", ...cellSymmetryReadings(symmetry?.unit ?? null)});
  }
  if (cells.includes("super")) {
    rows.push({level: "SUPER", ...cellSymmetryReadings(symmetry?.super ?? null)});
  }

  return {cells: rows, transforms, ops: opsValue(symmetry)};
}

// --- What the browser can count for itself ---
//
// Naming a group needs spglib, but *counting* one does not: a cell's factor
// group is the operations of the prim factor group that leave that cell's
// lattice invariant, which is a test on the transformation matrix alone. It
// costs one 3x3 product per operation and no request, so the counts follow the
// matrix as it is typed while any named symbol is still on its way.

// Whether one operation leaves a lattice invariant.
//
// The test is `R L = L M` for integer `M`. Written in the prim's own
// fractional coordinates -- where the operation is the integer matrix
// `M_R = P^-1 R P` that its site rep carries -- the superlattice `S = P T` is
// left invariant exactly when `T^-1 M_R T` is integral, and `M` is then that
// matrix. It is done in integers throughout: `adj(T) M_R T` is exact, and
// dividing by the determinant is a test of divisibility rather than a
// division, so no tolerance enters and no lattice is called invariant because
// a rounding went the helpful way.
export function leavesLatticeInvariant(matrixFrac: Matrix3, T: Matrix3): boolean {
  const det = determinant(T);
  if (det === 0) {
    return false;
  }
  const product = multiply(multiply(adjugate(T), matrixFrac), T);
  return product.every((row) => row.every((entry) => entry % det === 0));
}

// How many of a group's operations leave a lattice invariant.
export function countOpsLeavingLattice(
  matricesFrac: Matrix3[],
  T: Matrix3,
): number {
  return matricesFrac.filter((matrix) => leavesLatticeInvariant(matrix, T))
    .length;
}

// The symmetry of the three cells as far as counting can take it.
//
// `matricesFrac` is every operation of the prim factor group, in the prim's
// fractional coordinates -- `site_rep.matrix_frac` of the equivalents
// response, which is asked for whatever the supercell is and does not depend
// on it. Every one of them leaves the prim's own lattice invariant, that being
// what makes it a factor group operation, so the prim's count is simply how
// many there are.
export function countedSymmetry(
  matricesFrac: Matrix3[],
  primToUnit: Matrix3,
  unitToSuper: Matrix3,
): PrimSymmetry {
  const counted = (ops: number): CellSymmetry => ({
    spaceGroup: null,
    spaceGroupNumber: null,
    pointGroup: null,
    ops,
  });

  return {
    latticePointGroup: null,
    system: null,
    prim: counted(matricesFrac.length),
    unit: counted(countOpsLeavingLattice(matricesFrac, primToUnit)),
    super: counted(
      countOpsLeavingLattice(matricesFrac, multiply(primToUnit, unitToSuper)),
    ),
  };
}

// --- Arithmetic ---

function norm(v: number[]): number {
  return Math.sqrt(v.reduce((sum, x) => sum + x * x, 0));
}

// The angle between two vectors, in degrees. Clamped before the arc cosine:
// two parallel vectors can give a dot product a hair over one, which is not a
// number the arc cosine has an answer for.
function angleBetween(u: number[], v: number[]): number {
  const cosine = u.reduce((sum, x, i) => sum + x * v[i], 0) / (norm(u) * norm(v));
  return (Math.acos(Math.min(Math.max(cosine, -1), 1)) * 180) / Math.PI;
}

export function multiply(m: Matrix3, n: Matrix3): Matrix3 {
  return [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => [0, 1, 2].reduce((sum, k) => sum + m[i][k] * n[k][j], 0)),
  );
}

export function determinant(m: Matrix3): number {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

// How many cells of the smaller one the larger holds. The sign of the
// determinant is the handedness of the cell, which is not a count of anything.
function volume(m: Matrix3): number {
  return Math.abs(determinant(m));
}

// The adjugate: the transpose of the matrix of cofactors, which is the inverse
// times the determinant and so is integral wherever the matrix is.
function adjugate(m: Matrix3): Matrix3 {
  return [0, 1, 2].map((i) =>
    [0, 1, 2].map((j) => {
      const rows = [0, 1, 2].filter((r) => r !== j);
      const columns = [0, 1, 2].filter((c) => c !== i);
      const minor =
        m[rows[0]][columns[0]] * m[rows[1]][columns[1]] -
        m[rows[0]][columns[1]] * m[rows[1]][columns[0]];
      return (i + j) % 2 === 0 ? minor : -minor;
    }),
  );
}

export function isIdentity(m: Matrix3): boolean {
  return m.every((row, i) => row.every((entry, j) => entry === (i === j ? 1 : 0)));
}
