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
// One rule is this file's own, and it is about height rather than about
// wording. **Nothing the settings can change may change how tall the block
// is.** The rail is a column, and the Supercell settings that drive most of
// this are below the block in it: a row appearing here moves the very spinner
// that was pressed to make it appear, so a second press lands on whatever slid
// under the pointer -- another section's header, which opens or closes.
//
// So every row the settings can reach is drawn whatever it says. `P->U` is
// written out as an identity when the unit cell is the prim, and SUPER repeats
// PRIM when the prim is what is drawn: an identity nobody typed is worth less
// than a rail that stays still. What varies is only what the *prim* decides --
// how many lattice parameters there are to write, and whether the lattice has
// a conventional cell of its own -- and a change of prim reloads the page's
// answers anyway.
//
// The block earns that height back by folding: the three transformations are
// behind a control of the reader's own. Every row that names a cell stays,
// shut or open, because what those rows say as a matrix is typed is the
// reading the block is watched for. See `SummaryBlock.tsx`.

// A 3x3 matrix, by its rows, as CASM writes a transformation matrix. Whole
// numbers wherever one is typed; see `unitToSuper` for the one that is read.
export type Matrix3 = number[][];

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

// When two parameters are the same parameter, and when an angle is a right
// angle. CASM's own lattice tolerance, which is what decides the symmetry
// these readings are a consequence of -- and fifty times finer than the
// smallest difference either of them is written to, so nothing is called
// equal that would have been printed apart.
const SAME = 1e-5;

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

  // The conventional cell of the prim lattice, when the lattice is centred
  // and that cell is therefore not the prim's own. Its vectors are in the
  // prim's orientation, as the rows of the list, so the two rows read as two
  // cells of one lattice rather than as two lattices.
  conventional: {latticeVectors: number[][]} | null;

  prim: CellSymmetry | null;
  unit: CellSymmetry | null;
  super: CellSymmetry | null;
}

// One row naming a cell: what it is on the left, what it is on the right.
export interface SummaryCellRow {
  level: string;
  value: string;
  aside: string;

  // What the pointer resting on each reading says, or null where a reading is
  // not a group -- the lattice parameters, and a column with nothing in it.
  valueHover: SummaryHover | null;
  asideHover: SummaryHover | null;

  // Whether the block draws it while it is folded shut. Every row naming a
  // cell does: the lattices and the prim because they do not move, and the
  // unit cell and the supercell because watching their symmetry change as a
  // matrix is typed is what the block is for. Only the transformations fold
  // away, being three lines each and already written in the settings below.
  always: boolean;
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

  // The three transformations, drawn only while the block is open. Always all
  // three, whatever they are: see the note at the head of this file.
  transforms: SummaryTransform[];

  // What the OPS row says, or null while nothing has said. Always about the
  // supercell's factor group, including when the supercell is the prim.
  ops: string | null;
}

export interface PrimSummaryInput {
  // The prim's lattice vectors, each in Cartesian coordinates, as the rows --
  // `PrimGeometryData.lattice_vectors`. Null before the prim has arrived.
  latticeVectors: number[][] | null;

  // `P->U`, the cell the drawing is read in: the PRIM -> UNIT matrix in the
  // Supercell settings. Whole numbers, a unit cell being a supercell of the
  // prim like any other.
  primToUnit: Matrix3;

  // `U->S`, which multiplies that cell into the supercell drawn.
  //
  // A full matrix, and the only one of the three that can arrive as fractions:
  // a supercell typed straight into `P->S` need be no whole number of the unit
  // cells it is being read in, and `formatEntry` writes what it then says.
  // Zeros throughout where the unit cell has no volume to divide into.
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

// A lattice row's value: what it takes to reconstruct that cell, and no more.
//
// One rule, and no table of Bravais systems: **write one reading per distinct
// value, and never write a right angle.** A length repeated is a length the
// symmetry has fixed, and a right angle is what a reader assumes of any angle
// not mentioned, so neither is worth the width -- while anything else is
// exactly what tells this cell from the next one.
//
// It gives the design notes' table back for every system that has a standard
// setting, hexagonal excepted, where it writes the 120 degrees out. What it
// does that a table cannot is read a cell that is in no standard setting at
// all: a monoclinic prim whose unique axis is a rather than b says so, and the
// primitive cell of a centred lattice -- which has no standard shape, being
// rhombohedral for a cubic F lattice and worse for a body-centred tetragonal
// one -- is written exactly as it stands.
export function latticeValue(parameters: LatticeParameters | null): string {
  if (parameters === null) {
    return "";
  }

  const readings: string[] = [];
  const written: number[] = [];
  const write = (key: keyof LatticeParameters, digits: number, unit: string) => {
    const value = parameters[key];
    if (written.some((seen) => Math.abs(seen - value) < SAME)) {
      return;
    }
    written.push(value);
    readings.push(`${PARAMETER_LABELS[key]} = ${value.toFixed(digits)}${unit}`);
  };

  // The lengths carry no unit, and the angles carry theirs.
  //
  // Not an inconsistency. A CASM structure file's lattice vectors are numbers:
  // Angstroms is what the converters that write them use, and nothing in the
  // format requires it -- so writing `Å` here would put a claim on the reading
  // that the prim never made. Degrees are a different thing entirely: the
  // angle is computed from those numbers and could as well be given in
  // radians, so the degree sign says which was chosen rather than asserting
  // anything about the file.
  for (const key of ["a", "b", "c"] as const) {
    write(key, LENGTH_DIGITS, "");
  }
  written.length = 0;
  for (const key of ["alpha", "beta", "gamma"] as const) {
    if (Math.abs(parameters[key] - 90) >= SAME) {
      write(key, ANGLE_DIGITS, "°");
    }
  }
  return readings.join(", ");
}

// --- What a hover on a symbol says ---
//
// A Hermann-Mauguin symbol names a *type*: `Fm-3m` on the PRIM row and
// `Fm-3m` on the UNIT row are the same four characters about two different
// groups of the same crystal, and `m-3m` appears on three rows as three
// different groups. So each symbol carries a hover saying which group of this
// crystal it is about, in the words CASM uses for that group, and what that
// group's operations are.
//
// The words are CASM's and not this file's: prim factor group, supercell
// factor group, prim lattice point group, crystal point group. A reader who
// goes from here to the API or the docs meets the same names there.
//
// One line each, and no line anywhere about how a factor group comes to carry
// a space group symbol: the PRIM row says it as it names its own group -- the
// representative operations of the infinite space group, modulo the prim's
// translations -- and a rule stated beside every symbol on the block would be
// telling a reader something rather than answering what was hovered.

// Which cell a reading is about -- the three the block names, and the three
// the symmetry routes answer for.
export type SummaryCell = "prim" | "unit" | "super";

// One hover: what the group is called, and one line about it.
//
// The name is the whole reason the hover exists, so it is the first line and
// the block draws it a step brighter than the line under it.
export interface SummaryHover {
  name: string;
  says: string;
}

// What each cell's factor group is made of.
//
// The prim's is the whole of the crystal's symmetry; the other two are the
// subgroups of it that leave a lattice invariant, which is the test the
// `/prim/supercell/symmetry/` route makes and the same test the browser's own
// count makes while that route is on its way -- see `leavesLatticeInvariant`.
const FACTOR_GROUP: Record<SummaryCell, SummaryHover> = {
  prim: {
    name: "prim factor group",
    says: "the representative symmetry operations of the infinite space group, modulo primitive cell lattice translations",
  },
  unit: {
    name: "unit cell factor group",
    says: "the prim factor group operations that leave the unit cell lattice invariant",
  },
  super: {
    name: "supercell factor group",
    says: "the prim factor group operations that leave the supercell lattice invariant",
  },
};

// The point group of each cell's factor group.
//
// It is the same size as the factor group beside it, always: an operation's
// translation is settled by its rotation part once the lattice translations
// are divided out, so no two of a factor group's operations share one. What
// the two readings of a row tell apart is therefore the symbol and never the
// count, which is why the count is what a row falls back to for either.
const CRYSTAL_POINT_GROUP: Record<SummaryCell, SummaryHover> = {
  prim: {
    name: "prim crystal point group",
    says: "the rotation parts of the prim factor group operations",
  },
  unit: {
    name: "unit cell crystal point group",
    says: "the rotation parts of the unit cell factor group operations",
  },
  super: {
    name: "supercell crystal point group",
    says: "the rotation parts of the supercell factor group operations",
  },
};

// The point group of the prim *lattice*: the one group on the block that is
// about no crystal at all, which is why it sits on the PRIM LATTICE row and
// not beside the crystal point group it is so easily read as. For a basis with
// the full symmetry of its lattice the two are the same group, and the hover
// is then the only thing on the block saying they were asked separately.
export const LATTICE_POINT_GROUP_HOVER: SummaryHover = {
  name: "prim lattice point group",
  says: "the symmetry operations that leave the origin and primitive cell lattice invariant, ignoring the basis",
};

// What a cell row says, from what is known of that cell's symmetry.
//
// The two columns are one reading each, and they slide: with the space group
// named it and the point group are what is worth saying, and the count of
// operations is not -- the group has a name, and its size follows from the
// name. It is only when there is no name that the count is the most that can
// be said.
//
// The hovers slide with them, since which group a column is about is what the
// column happens to be carrying: a value is the factor group where it is a
// space group symbol or a count and the crystal point group where the space
// group lookup has failed and the point group has moved left into its place.
export function cellSymmetryReadings(
  symmetry: CellSymmetry | null,
  cell: SummaryCell,
): {
  value: string;
  aside: string;
  valueHover: SummaryHover | null;
  asideHover: SummaryHover | null;
} {
  if (symmetry === null) {
    return {value: "", aside: "", valueHover: null, asideHover: null};
  }
  const {spaceGroup, spaceGroupNumber, pointGroup, ops} = symmetry;
  const count = ops === null ? "" : opsCount(ops);

  // A count is a count of the factor group, and hovers as one wherever it has
  // landed: it is the same group the symbol it stands in for would have named.
  const counted = count === "" ? null : FACTOR_GROUP[cell];

  if (spaceGroup !== null) {
    const number = spaceGroupNumber === null ? "" : ` (${spaceGroupNumber})`;
    return {
      value: `${spaceGroup}${number}`,
      valueHover: FACTOR_GROUP[cell],
      aside: pointGroup ?? count,
      asideHover: pointGroup === null ? counted : CRYSTAL_POINT_GROUP[cell],
    };
  }
  if (pointGroup !== null) {
    return {
      value: pointGroup,
      valueHover: CRYSTAL_POINT_GROUP[cell],
      aside: count,
      asideHover: counted,
    };
  }
  return {value: count, valueHover: counted, aside: "", asideHover: null};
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
// row, on a closed section, in a chip, and beside a matrix in the settings.
//
// The count is written by the rule below, so a supercell that is half a unit
// cell says `1/2 unit / super`. Two slashes in one reading is not ideal and is
// still the honest one: the first is the ratio's own word and the second is
// "per", and rounding the count to `0` or `1` would say the supercell holds a
// number of cells it does not.
export function volumeRatio(n: number, of: string, per: string): string {
  return `${formatEntry(n)} ${of} / ${per}`;
}

// How wide a denominator a fraction is written over. Beyond this the number is
// written as a decimal instead: the fractions that arise are `k / det(P->U)`,
// and a unit cell of more than sixty-four prim cells is not one anybody is
// reading a supercell against.
const LARGEST_DENOMINATOR = 64;

// How near a whole number counts as being one. See `unitToSuperOf` in
// `supercellMatrices`: the rational entries this has to tell apart are
// `k / det(P->U)`, and a determinant is a handful of cells.
const WHOLE_ENTRY = 1e-9;

// A number as a matrix entry or a count of cells is written.
//
// A whole number is written plainly; anything else is written as the fraction
// it is -- `1/2`, `-3/4`. The reader's question about a held `U->S` is how many
// unit cells the supercell is, and `0.5` answers it in a unit the question was
// not asked in. A decimal is the last resort, for a number that is no simple
// fraction at all.
//
// Here rather than with the matrices themselves because it is a matter of
// wording, which is what this file holds -- and because `volumeRatio` above
// needs it, while `supercellMatrices` already reads its arithmetic from here.
export function formatEntry(x: number): string {
  if (!Number.isFinite(x)) {
    return "—";
  }
  if (Math.abs(x - Math.round(x)) < WHOLE_ENTRY) {
    return `${Math.round(x)}`;
  }
  for (let d = 2; d <= LARGEST_DENOMINATOR; d++) {
    const n = x * d;
    if (Math.abs(n - Math.round(n)) < 1e-6) {
      return `${Math.round(n)}/${d}`;
    }
  }
  return x.toFixed(3);
}

// The three transformations, in the order they are drawn.
//
// Always all three. Which of them is an identity, and whether two of them are
// the same matrix, is exactly what the settings change, and a row that came
// and went with that would move the rail under the press that changed it.
export function summaryTransforms(
  primToUnit: Matrix3,
  unitToSuper: Matrix3,
): SummaryTransform[] {
  return [
    transform("P→U", primToUnit, "prim", "unit"),
    transform("U→S", unitToSuper, "unit", "super"),
    transform("P→S", multiply(primToUnit, unitToSuper), "prim", "super"),
  ];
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

  const cells: SummaryCellRow[] = [
    {
      level: "PRIM LATTICE",
      value: latticeValue(
        latticeVectors === null ? null : latticeParameters(latticeVectors),
      ),
      aside: symmetry?.latticePointGroup ?? "",
      // The parameters are not a group and have no hover; the point group
      // beside them has one, once there is a point group to hover.
      valueHover: null,
      asideHover:
        symmetry?.latticePointGroup == null ? null : LATTICE_POINT_GROUP_HOVER,
      always: true,
    },
  ];

  // The conventional cell, when there is one to tell apart from the prim's.
  // The two are named where they are written rather than in the readings
  // themselves: an `a` quoted for a centred lattice is conventionally the
  // conventional cell's and not the prim's, and a row that carried both would
  // have to say which was which anyway.
  //
  // Whether it is drawn is the prim's to decide and not the settings', which
  // is why it can be one of the rows that stay.
  if (symmetry?.conventional != null) {
    cells.push({
      level: "CONV. LATTICE",
      value: latticeValue(latticeParameters(symmetry.conventional.latticeVectors)),
      aside: "",
      valueHover: null,
      asideHover: null,
      always: true,
    });
  }

  cells.push({
    level: "PRIM",
    ...cellSymmetryReadings(symmetry?.prim ?? null, "prim"),
    always: true,
  });
  cells.push({
    level: "UNIT",
    ...cellSymmetryReadings(symmetry?.unit ?? null, "unit"),
    always: true,
  });
  cells.push({
    level: "SUPER",
    ...cellSymmetryReadings(symmetry?.super ?? null, "super"),
    always: true,
  });

  return {
    cells,
    transforms: summaryTransforms(primToUnit, unitToSuper),
    ops: opsValue(symmetry),
  };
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
    conventional: null,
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
//
// Rounded when it is a whole number to within nothing: `U->S` can be a matrix
// of exact fractions, and the determinant of one is a whole number reached
// through three divisions -- "8.000000000000002" cells is a count nobody wants
// to read. A volume that is genuinely fractional is left as it is, since a
// supercell smaller than the cell it is read in is exactly what that says.
const WHOLE = 1e-9;

function volume(m: Matrix3): number {
  const size = Math.abs(determinant(m));
  return Math.abs(size - Math.round(size)) < WHOLE ? Math.round(size) : size;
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
