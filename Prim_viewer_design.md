# The Prim viewer — design notes

A working document for the refresh of the react Prim viewer (`/project/:proj_id/prim/react/vis`).
It holds the wording of the settings rail and the decisions taken so far; the drawings live on the design canvas.

The refresh keeps the two-pane layout, the edge-reveal chrome, and the order the sections already have.
Sections are not grouped.


## What a closed section says

Every section header carries its current value on the right, so the rail can be read without opening anything.
The starting point is the "value, named" wording: the value is written with the name of what it sets, so a number is never ambiguous.

| # | Section | Nothing touched | In use |
|---|---------|-----------------|--------|
| 1 | Highlighting | (nothing) | `Default occ. - Si` |
| 2 | Markers | `size 1.0×` | `size 0.5×` |
| 3 | Supercell | `primitive, vol. 1` | `2×1×1, vol. 2` |
| 4 | Symmetry | (nothing) | `2 x, x, -x` |
| 5 | View options | `single point, unit cells` | `orthographic, unit cells` |
| 6 | Background grid | (nothing) | `primitive cells` |
| 7 | Projection axes | `001, 010, 001 of prim` | `~110, ~11̅0, ~001 of unit` |

The state in the second column throughout: a 2×1×1 block, the Mg sites highlighted, three operations applied, orthographic.

Copy and restore is no longer one of them: its two buttons sit in the bar above the view, so the rail holds seven sections. See the decisions below.

Rules the wording follows:

- Lower case, except for what is a proper name in the crystal — species, Hermann-Mauguin symbols, lattice vector labels.
- A comma separates two readings of one section; nothing else is punctuated.
- A number that has a unit carries it (`1.0×`, `[0 0 1]`); a bare count does not (`3 applied`).
- **View options** always names both readings, including when the second is that nothing is outlined: `orthographic, no cells`.
- A section whose default is *nothing chosen* — highlighting, symmetry, background grid, copy and restore — says nothing until something is chosen. A section that always has a value — markers, supercell, view options, projection axes — always says it. Text on a header therefore means a choice has been made, which is the second reason no dot is needed.

Open on the wording:

- **Highlighting** — still open, and now costed. The value column is 184 px, about 27 characters at 11 px in the rail's mono. Naming the attribute with the *existing control labels* does not fit (`Default occupant (chemical name) - Si` is 37), but purpose-written short names do: `occ. Si`, `chem. Si`, `allows Si`, `b 1`, `equiv. s1`, `DoF disp`, `site sym. m3̅m`. A space separates them, not the ` - ` the table shows, since nothing but a comma is punctuated. The value alone (`Si`) always fits but reads the same for four different attributes, and leaves `1` for a sublattice.
- **Copy and restore** has no state of its own, so `as JSON` is filler. It could say nothing, or say what was last done (`copied`, `restored`).
- **Background grid** has two settings and two more below them (the chosen vectors); `primitive cells, chosen` says which lattice and which cell but not which vectors.

### When the unit cell matrix is not diagonal

`2×1×1` is a reading of the diagonal, and there is no diagonal to read when the matrix is not one — which is the ordinary case for a conventional cell of a centred lattice, and for anything the equivalents walk onto. Four ways out, in the order they were considered:

| Says | Non-diagonal example | Cost |
|------|----------------------|------|
| the volume alone | `vol. 4` | always true, always short; the shape is gone |
| the columns, inline | `(1 1 0)(1 1̅ 0)(0 0 1)` | exact; ~24 characters, and the rail reads as a matrix rather than a sentence |
| the name, when it has one | `conventional, vol. 4` | covers the cases that are actually reached; needs the conventional cell from the API |
| the Smith normal form | `2×2×1` | tempting and wrong: it is the shape of the periodicity, not of the cell drawn, and it would read as a diagonal the user never typed |

**Proposed:** name it when it can be named, count cells when it cannot.

> **Decided — the Projection axes header names the live camera direction.**
> The indices are not in `ProjectionAxesSettings`; the section keeps them out
> of react on purpose, writing them into the DOM as the view turns so that a
> drag does not re-render the view (see `Cell` in `ProjectionAxesControl.tsx`).
> The header does the same, which it can because a section's value is a node
> and not a string: `ProjectionAxesValue.tsx` mounts one span, subscribes to
> the same camera link, and never asks the page to render. An axis reads `~110`
> unless the camera is within 0.05° of it, which is the same `0.0°` the section
> shows, and then it drops the tilde.

- `primitive, vol. 1` — the primitive cell.
- `2×1×1, vol. 2` — any diagonal matrix, read off the diagonal.
- `conventional, vol. 4` — the matrix equals the conventional cell of this lattice.
- `vol. 4` — anything else, the number of primitive cells

The exact matrix is never more than one click away, since opening the section shows it, and the drawing shows it too. What the closed header is for is the size of what is on screen, and the number of primitive cells is that size whether or not the matrix is diagonal.

The same rule applies to `T_scel` once `Mult.` can be a diagonal or a full matrix: the header reads the product, not the two factors.


## Decisions

### No "changed from the default" mark

Sections do not carry a dot for differing from their default.
The value on the header is the whole signal: a reader who knows the defaults can see what has moved, and one who does not is not helped by a mark that only says "something".

### The legend names the occupants that are drawn

The legend in the corner of the view lists one marker and one name per occupant that actually appears in the drawing.
Occupants that are allowed but not drawn are not listed.

Under the occupants it names the lattice vectors that are drawn, by the labels they carry in the scene:

| Drawn set | Label |
|-----------|-------|
| primitive cell | `a, b, c — prim` |
| unit cell | `a', b', c' — unit` |
| supercell | `A, B, C — super` |

**Equal lengths repeat a letter.** When two of a set's vectors are equivalent the labels repeat: `a, a, c`; when all three are, `a, a, a`.
Open: what decides equivalence, and where the answer comes from — the lattice point group relating the vectors is the natural test, and the prim-viewer routes are to stay lattice-only (see the cost note), so it has to be computable from the lattice alone.

### The status line does not count operations

How far the structure has travelled is worth saying; how many presses it took is not.
The line under the view reads the translation and whether the structure is home, and says nothing about the number of operations applied.


### Taken on 2026-08-21, while building the refresh

**Copy and restore moves to the bar above the view.** `COPY STATE` and `RESTORE`
sit with `RESET VIEW` and the projection toggle, and the rail loses its eighth
section. They act on the whole view rather than on any one setting, so a section
of the rail was never where they belonged.

**There is no "reset all" on the rail.** It was drawn on the board and then taken
off. A reset of the settings alone is a narrow thing, since the position, the
cell, and the applied operations each already have their own control; a reset of
everything is a page refresh, and the page has one of those.

**The chips above the view carry only what the Summary does not.** The Summary
block holds the lattices, the matrices and the volumes, so the chips are left
with what changes as the drawing does: how many sites are drawn, and how many
are highlighted.

Periodic images are *not* counted as sites, and are not written on the chip
either — a bar over the drawing is read at a glance, and a second number there
is one to work out rather than take in. What says so is a hover, carried by both
chips: *count does not include periodic images*.

| State | Chips |
|-------|-------|
| any number of images | `2 sites` |
| highlighting on | `2 highlighted`, beside it |

**The highlighted chip is drawn in the highlight's own colour**, so that the
tally and the rings it counts read as one subject; the sites chip carries no
tint, being the ordinary state of the drawing with nothing to announce. The ring
is cyan, which no text can be set in: the hue is kept and the values are moved
until they read. The border has to be deepened further than looks necessary —
a pale cyan outline on a white bar is about 1.7:1 and is simply not seen, which
loses the one thing the tint is for.

**A section title is bold, not medium.** The boards set them at 500. The face is
monospaced and so has no narrow letters to darken a word: at 500 a title is
barely a step off the value beside it. 700 is what the rail ships.

**The face is carried with the build.** Roboto Mono is self-hosted from
`@fontsource/roboto-mono` at 400/500/700 rather than linked from a CDN — the
viewer ships inside the `casm-project` wheel and is served from a local process,
often with no route out.

Two things fell out of setting it up:

- **The kit that was linked before had no 500 weight**, so every `font-weight:
  500` in the app — this rail, and MUI's own `subtitle2`, `button` and `h6` —
  had been rendering at 400. `font-synthesis: none` in `index.css` (right to
  keep, since synthetic bold smears a mono face) meant it could not be faked.
- **Roboto Mono carries no combining marks at all** — not U+0305, and not U+0304
  either. Checked against the glyph tables of both the Typekit kit and the
  Google subsets. Every overbar in this document is therefore drawn by the
  *fallback* font, which is why the theme's fallback stack must be monospaced
  through to the end: a proportional fallback draws the bar against its own
  advance width and the columns of indices stop lining up.

**The view sits on a ground of its own, with 8 px corners.** The drawing had no
edge and floated in the middle of the page. The ground is one step away from the
page in each mode — a shade off white in light, a shade under the page in dark —
so the view reads as a recess whichever way round the page is.

**The Supercell header speaks until the Summary block exists.** It is to go
silent once the Summary is above it, as the rule further down says; until then
it is the only place its shape and volume are written.

**A cell is named the same everywhere.** `prim`, `unit`, `super` — the legend's
short forms — on the Projection axes header as well. Cartesian is `cart`, and
without an "of": it is the one mode that reads against no lattice, so there is
no cell for the indices to belong to.

**A negative Miller index carries an overbar, not a minus.** The header is one
run of text, where `1-10` could be read as three indices or as two. The section
can write `-1` because each index has a fixed-width cell of its own to sit in.

**The state box lives under the header, not in the rail.** `RESTORE` needs
somewhere a state can be pasted, and reading the clipboard needs a permission
the page often does not have — a clipboard-only restore is a button that
silently does nothing. The box is a strip below the header that costs the view
no height until one of the two buttons is pressed.

**There is one `RESET VIEW`, and it is in the bar.** It was in the view as well;
two identical resets on screen at once is one too many.

**Projection is set in the bar and nowhere else.** `PERSP | ORTHO` is one press
while watching the drawing, which is what the choice is for. It has left View
options, whose header now names only the cells that are outlined: a header that
reads out a setting its section does not hold sends the reader to the wrong
place to change it.


## To design

### Rotating the view, always reachable

Rotating the view is only available inside the Projection axes section today.
It should be reachable at all times — a small cluster near the view rather than a setting to open.

It rotates about one of four bases, and the basis is part of the control:

| Basis | What it turns about |
|-------|---------------------|
| `b1, b2, b3` | the view axes |
| `a, b, c` | the primitive lattice vectors |
| `a', b', c'` | the unit cell lattice vectors |
| `x, y, z` | the Cartesian axes |

**It sits in a row of its own beneath the view**, above the line that reads the translation — the cluster keeps the shape it had under the orientation dial, and stops covering the drawing. It costs the view column about 34 px. The header and a floating strip were the alternatives; both are kept on the canvas, dimmed.

Three sections, divided by hairlines:

| Section | Holds |
|---------|-------|
| about what | the basis the axes belong to: the view axes, or any of the three lattices |
| which way | a pair of buttons per axis, turning the view in the two senses by the step |
| by how much | `15° · 45° · 90°`, and a field beside them |

The three steps are **only shortcuts into the field**: pressing one fills it, and typing a value that is not one of them lights none of them. The field takes any whole angle **from 1° up** — one degree is as fine as it goes, and 0 clamps back to 1.

Nothing about the crystal moves: this aims the camera, and is not an operation applied to the structure.

Open: whether the row shares the translation line rather than sitting above it, and whether the four bases are a select or a cycle.

### The Summary block

A block at the head of the rail, above `Settings`, titled **Summary**. It never closes, and it holds the three lattices and the transformations between them:

| Row | Carries |
|-----|---------|
| `PRIM LATTICE` | the Bravais parameters of the primitive lattice, and the lattice point group |
| `PRIM` | the space group, and the crystal point group |
| `UNIT` | the space group of the unit cell's factor group, and its crystal point group |
| `SUPER` | the space group of the supercell factor group, and its crystal point group |
| `P→U` | the prim → unit cell matrix, and `4 prim / unit` |
| `U→S` | the unit cell → supercell matrix, and `2 unit / super` |
| `P→S` | the prim → supercell matrix, and `8 prim / super` |
| `OPS` | how many operations are in the supercell factor group |

Volumes are written as a ratio — `N x / y`, "N x per y" — which names both cells and reads the same on a row, on a closed section, and in a chip.

**When prim → unit is the identity, three things go:** the `UNIT` row, `P→U`, and `U→S`. Each would only repeat something already on the board — the `UNIT` row repeats `PRIM`, `P→U` is an identity nobody typed, and `U→S` repeats `P→S`. About 90 px of rail comes back.

The `LATTICE` row carries only what the Bravais system leaves free:

| System | Shown |
|--------|-------|
| cubic | `a` |
| tetragonal, hexagonal | `a, c` |
| rhombohedral | `a, α` |
| orthorhombic | `a, b, c` |
| monoclinic | `a, b, c, β` |
| triclinic | `a, b, c, α, β, γ` |

Open:

**Where the space group symbols come from.** `libcasm.sym_info.spg_type(symgroup)` — on `Prim.factor_group` for the prim row, and on `Supercell.factor_group` for the unit cell and supercell rows, which also gives the sizes the `OPS` row wants. It returns an spglib `SpaceGroupType`, or `None` when the lookup fails, which is what the fallback to point group and op count is for.

Checked against the worked example on 2026-08-20:

| Cell | `T` | ops | `spg_type` |
|------|-----|-----|------------|
| prim | `I` | 48 | `Fm-3m` (225), point group `m-3m` |
| conventional | `[[-1,1,1],[1,-1,1],[1,1,-1]]` | 48 | `Fm-3m` (225) |
| 2×1×1 of conventional | `[[-2,1,1],[2,-1,1],[2,1,-1]]` | 16 | `I4/mmm` (139), point group `4/mmm` |

Two things fall out of that:

- **spglib's symbols are ASCII** — `Fm-3m`, `m-3m`. The overbar form the rail shows (`Fm3̅m`, `m3̅m`) is ours to render: replace `-<digit>` with the digit plus U+0305.
- **`Supercell.factor_group` means building a `Supercell`**, which is the 1700× cost the prim-viewer routes avoid. A large supercell needs a fast path — the group itself is the prim factor group filtered by the lattice test (`R L = L M` for integer `M`), and only the symbol lookup needs a `SymGroup` with a lattice attached.

**What the space group on the `UNIT` and `SUPER` rows means.** It is the space group of that cell's factor group — for the supercell, `G_S`: the operations of the prim factor group that leave the supercell lattice invariant, together with the prim's translations. It is a subgroup of the prim's space group, and it changes as the cell changes, which is what makes the row worth having.

In the worked example: the conventional cell of an FCC prim keeps all 48 operations, so `UNIT` reads `Fm3̅m (225)` again — the same symbol as `PRIM`, and correctly so. The 2×1×1 supercell keeps 16, and an F-centred lattice carrying `4/mmm` is `I4/mmm (139)` in its own setting.

Where the rest comes from: shapes, volumes and the third matrix are arithmetic in the browser (`T_unit`, `M`, `T_unit · M`, and their determinants). Each factor group is the operations of the prim factor group that leave the respective lattice invariant — a test on `T` alone (`R L = L M` for integer `M`), which stays clear of building a `Supercell`.

**The Supercell section header says nothing while the Summary block is present.** Every reading it could carry is already two inches above it.

### The Supercell settings

**Unit cell type** — a select: `Primitive`, `Conventional`, `General`. This replaces resetting the matrix by hand: primitive is the identity, and general is the user's own matrix.

> **TODO — `Conventional` is not available yet.** The conventional cell has to come from the API and that endpoint does not exist. Until it does, the option ships disabled. When it is written it must be **lattice-only**, or it restores the 1700× regression the prim-viewer symmetry routes were fixed for.

**Prim → unit** is drawn under it. It is editable only for `General`, and only then does it carry a `MAKE CANONICAL` of its own. For `Primitive` it is not drawn at all; for `Conventional` it is drawn but held.

**Both supercell transformations are always drawn.** A `SET` toggle chooses which one is being edited — `unit → super` or `prim → super`; the other greys and reads as a result that follows. Beside it, a mode toggle in the shape of `PERSP | ORTHO`:

| Mode | What is editable |
|------|------------------|
| `×n` | the three diagonal entries, linked — typing one types all three |
| `diag` | the diagonal; the off-diagonals are held at zero |
| `3×3` | every entry |

The block is held at the height of the tallest mode, so switching never moves what is under it.

**`MAKE CANONICAL`** acts on `prim → super`, because that is the matrix CASM defines a canonical form for. It canonicalises `prim → super` and then rewrites `unit → super` so the pair still agrees with `prim → unit`.

**Copy** sits beside every 3×3 label and returns the matrix as JSON in CASM's row order — `[[-2, 1, 1], [2, -1, 1], [2, 1, -1]]` — ready to paste into a CASM input file.

## Notation

> **Under review — do not implement the rule below yet.** How overbars are to be
> written in *space group* symbols is unsettled, and the rendering rule further
> down (replace `-<digit>` with the digit plus U+0305) is what is in question.
> Nothing in the viewer converts them today: an operation's header value shows
> CASM's description as CASM writes it.
>
> Settled separately, and not affected: a **negative Miller index** carries an
> overbar. The Projection axes header writes `~11̅0`, because it is one run of
> text where `1-10` could be read as three indices or as two.

Overbars are a digit or a letter followed by U+0305, COMBINING OVERLINE — there are no precomposed overbarred glyphs. To copy:

```
1̅  2̅  3̅  4̅  5̅  6̅  7̅  8̅  9̅  0̅
x̅  y̅  z̅   a̅  b̅  c̅   h̅  k̅  l̅   u̅  v̅  w̅   m̅  n̅
```

Assembled:

```
1̅   2̅   3̅   4̅   6̅
3̅m   4̅3m   6̅m2   4̅2m   m3̅m
(1̅10)   [1̅1̅0]   {1̅00}   ⟨11̅0⟩
2 x, x, x̅      3̅ 0, 0, z; 0, 0, 0      4̅ 0, 0, z; 0, 0, 0
```

In source, write the escape rather than the literal, so an editor or a diff cannot lose the combining mark: `"1\u0305"`, `"x\u0305"`, and in JSX `{"4\u03053m"}`.

U+0304, COMBINING MACRON, gives `1̄` and is what some fonts draw more tightly; U+0305 is the right one and spans the full glyph width in Roboto Mono.

A combining mark adds no advance width, so `x̅` occupies one monospace column exactly as `x` does and columns of indices stay aligned. What it can do is collide with a tight line-height: the bar sits above the cap height and is the first thing clipped, so any row that carries one needs the line box checked — the 44px section header and the 11px readouts especially.


## The canvas

The drawings are at https://claude.ai/code/artifact/c7810899-20f4-4357-a1ad-0b0129036378 — page "Direction A" for this design, page "Directions" for the two alternatives it was chosen over.
The boards run ahead of the code in places and behind it in others. Where they disagree with this document, this document is the spec. Still to be brought into line on the boards:

- the "changed from the default" dot, and a legend listing occupants that are not drawn;
- `Copy and restore` drawn as a rail section as well as in the bar, and a `Reset all` in the rail's head;
- section titles at weight 500, and the pre-"value, named" header wording (`none`, `site size 1.0`, `off`, `as JSON`, `1×1×1 · ×1`);
- the Supercell section drawn with the old `T` and scalar `Mult.`; the redesigned one is on the "Supercell settings, redesigned" board.
