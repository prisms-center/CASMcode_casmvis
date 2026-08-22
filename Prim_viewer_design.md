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
| 2 | Markers | `size 1.00×` | `size 0.50×, rest 0.00×` |
| 3 | Supercell | (nothing) | (nothing) — see below |
| 4 | Symmetry | (nothing) | `2 x, x, -x` |
| 5 | View options | `single point, unit cells` | `orthographic, unit cells` |
| 6 | Background grid | (nothing) | `primitive cells` |
| 7 | Projection axes | `001, 010, 001 of prim` | `~110, ~11̅0, ~001 of unit` |

The state in the second column throughout: a 2×1×1 block, the Mg sites highlighted, three operations applied, orthographic.

Copy and restore is no longer one of them: its two buttons sit in the bar above the view, so the rail holds seven sections. See the decisions below.

Supercell is the one section that always has a value and never says it: the Summary block at the head of the rail carries every reading it could take. The wording worked out for it is kept below, since the question it answers — how to read a cell whose matrix has no diagonal — came back on the Summary block's own rows.

Rules the wording follows:

- Lower case, except for what is a proper name in the crystal — species, Hermann-Mauguin symbols, lattice vector labels.
- A comma separates two readings of one section; nothing else is punctuated.
- A number that has a unit carries it (`1.00×`, `[0 0 1]`); a bare count does not (`3 applied`).
- **A length in the crystal's own coordinates names no unit.** A CASM structure file's lattice vectors are numbers — Ångströms is what the converters that write them use, and nothing in the format requires it — so a viewer that wrote `Å` would be asserting something its input never said. The hover card already writes `x_cart` bare for the same reason.
- **The `×` is what tells a multiple from a length.** `1.00×` is a multiple of something the drawing already has; `0.12` is a width in the coordinates the crystal is drawn in. Writing the highlight width as `0.12×` would say it scaled with the marker, which is the one thing it deliberately does not do.
- A number written on a header is written to the precision its control can be set to. The marker sliders step by five hundredths and by hundredths, so their readings carry two decimals: a header that says `0.10×` while the slider under it sits on 0.12 denies the control rather than summarising it.
- **View options** always names both readings, including when the second is that nothing is outlined: `orthographic, no cells`.
- A section whose default is *nothing chosen* — highlighting, symmetry, background grid, copy and restore — says nothing until something is chosen. A section that always has a value — markers, supercell, view options, projection axes — always says it. Text on a header therefore means a choice has been made, which is the second reason no dot is needed.

Open on the wording:

- **Highlighting** — still open, and now costed. The value column is 184 px, about 27 characters at 11 px in the rail's mono. Naming the attribute with the *existing control labels* does not fit (`Default occupant (chemical name) - Si` is 37), but purpose-written short names do: `occ. Si`, `chem. Si`, `allows Si`, `b 1`, `equiv. s1`, `DoF disp`, `site sym. m3̅m`. A space separates them, not the ` - ` the table shows, since nothing but a comma is punctuated. The value alone (`Si`) always fits but reads the same for four different attributes, and leaves `1` for a sublattice.
- **Copy and restore** has no state of its own, so `as JSON` is filler. It could say nothing, or say what was last done (`copied`, `restored`).
- **Background grid** has two settings and two more below them (the chosen vectors); `primitive cells, chosen` says which lattice and which cell but not which vectors.

### When the unit cell matrix is not diagonal

*Written for the Supercell header, which is now silent. It is kept because the
Summary block met the same question and answered it differently: the block has
room for the matrix itself, so it writes the matrix and the volume as a ratio
and never has to name a shape at all.*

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

### Markers is one section, one component, and three rows

The section holds everything about how a marker is *drawn* and nothing about what it stands for, which is why it is the same section on every viewer built on `PrimStructureView`. It lives in `MarkersSettings.tsx` and both pages render it; a third viewer holds the three values and renders the same thing. The two copies it replaced had already drifted apart in their slider props, which is the ordinary fate of a section written twice.

| Row | Sets | Range |
|-----|------|-------|
| Site size | every marker, against its species' nominal radius | `0.00×` – `3.00×` |
| Unhighlighted | a marker outside the highlight, against one inside it | `0.00×` – `1.00×` |
| Highlight width | the outline of a highlighted marker, as a length | `0.00` – `0.50` |

**A row is name, slider, reading.** The captions used to sit on their own line above each slider, which spent a third of the section on words that fit beside the control — and the rail's height is what the view is competing for. Read down the left edge the three names are a column with their values to the right, which is how the rail's own section headers are read.

The reading at the end of the row is what pays for the rest: with the number always on screen the hover bubble is redundant and so is a labelled mark under the track, and both go. The mark stays as an unlabelled tick at the setting's own default, because *where do I get back to* is worth seeing while dragging.

**Both sizes go to zero, and zero is a setting rather than a degenerate value.** Site size at zero leaves the cell lines, the grids, the lattice vectors and the symmetry elements with nothing in front of them, which is the only way to read a plane or an axis running through a dense block. Unhighlighted at zero leaves the highlight standing alone in its cell, which is the end of the argument that put the slider there and the thing a dense block wants most. Both are reached by a slider and undone by the same one.

**The highlight width is a length, not a fraction of the site.** It is added to the marker's radius rather than multiplied into it, which is how a line width works everywhere else: the width a line is drawn at does not depend on the size of what it encloses. It names no unit — see the wording rules above; a CASM structure file's lattice vectors are numbers, and Ångströms is a converter's convention rather than the format's.

*This was got wrong first, and the argument for the fraction was exactly backwards.* It ran: a thickness that reads well on one marker size reads as a hairline or as a halo on another, and the marker size is the slider two rows above it — so tie the two together. What that misses is **why** the marker size is moved. Shrinking the markers is how a crowded block is made readable; it is what lets the sites behind the front ones be seen at all. So the two sliders pulled against each other, and the highlight thinned away at exactly the moment more of the crystal came into view and the highlight was most needed. Reported from use, not from reading the code — "I shrink the site size to see more sites, but then the highlight shrinks too."

Still a width **in the scene** — in the coordinates the crystal itself is drawn in — rather than a number of pixels, which is the one way it is unlike a pen width: the outline is a shell, so it is occluded by whatever is in front of it and it holds still against the crystal as the camera turns. Zooming scales it with everything else. Holding a pixel size instead would mean recomputing every instance every frame, since under perspective the world-per-pixel scale differs per site — a real cost on a block of a hundred thousand atoms, for a property that is not what was being asked for.

Two zeros, and both are cases rather than radii. At **zero width** no shell is drawn at all: a shell of exactly the site's own radius is two surfaces in one place, and what that looks like is not "no outline" but the site flickering between two colors as the camera moves. At **zero site size** the outline goes too, even though an absolute width would still give it a radius — `Site size 0.00×` means no markers are drawn, and a shell with nothing inside it is not an outline but a disc of the highlight color where an atom used to be.

**Only the first two readings reach the header.** The site size always, and the unhighlighted size when it has been moved off full size — that is the setting that can empty the drawing of everything but the highlight, and a reader who closed the section deserves to be told. A thicker or thinner ring explains itself on screen where missing atoms do not, so the highlight width is not a third reading; three readings on a header is a list rather than a sentence.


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
- **Nor U+2192**, the arrow the Summary block's `P→U` is written with — its
  latin subset carries U+2191 and U+2193 and not the one between them. It comes
  from the fallback like the overbars do, and keeps its column for the same
  reason. What *is* in the face, in its `greek` subset, is `α β γ`, which the
  lattice rows want.

**The view sits on a ground of its own, with 8 px corners.** The drawing had no
edge and floated in the middle of the page. The ground is one step away from the
page in each mode — a shade off white in light, a shade under the page in dark —
so the view reads as a recess whichever way round the page is.

**The Supercell header is silent.** The Summary block above it holds every
reading it could carry — the shape of the cell, the volume, the matrix itself —
and a reading written twice on one column is one to reconcile rather than to
take in. It is the one section that always has a value and says none of it.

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

*Built on 2026-08-21. What follows is what it does, with the reasoning that
settled each part; where a question was open, the answer is marked **Decided**.*

A block at the head of the rail, above `Settings`, titled **Summary**. It never closes, and it holds the lattices the drawing is built from and the transformations between them:

| Row | Carries |
|-----|---------|
| `PRIM LATTICE` | the parameters of the primitive cell, and the lattice point group |
| `CONV. LATTICE` | the parameters of the conventional cell, for a centred lattice |
| `PRIM` | the space group, and the crystal point group |
| `UNIT` | the space group of the unit cell's factor group, and its crystal point group |
| `SUPER` | the space group of the supercell factor group, and its crystal point group |
| `P→U` | the prim → unit cell matrix, and `4 prim / unit` |
| `U→S` | the unit cell → supercell matrix, and `2 unit / super` |
| `P→S` | the prim → supercell matrix, and `8 prim / super` |
| `OPS` | how many operations are in the supercell factor group |

Volumes are written as a ratio — `N x / y`, "N x per y" — which names both cells and reads the same on a row, on a closed section, and in a chip.

It is drawn full-bleed on the rail rather than as the card the board shows: the
rail is one column with two titled regions, `SUMMARY` and `SETTINGS`, each an
eyebrow over rows raised off the rail's ground. A card at the head of a list of
full-width sections reads as something that arrived from elsewhere.

**A cell that is the same as the one before it is not written again, and neither
is the identity that relates them.** The design notes stated this for the case
that reaches it most often — prim → unit is the identity, so the `UNIT` row,
`P→U` and `U→S` all go, since each would only repeat something already on the
board and about 90 px of rail comes back. The same argument covers the other
end: with `Mult.` at 1 the supercell *is* the unit cell, and a `SUPER` row
repeating `UNIT` is worth no more than a `UNIT` row repeating `PRIM`. What
survives a collapse is the outermost naming of it, so the row that is left is
`SUPER` and the matrix that is left is `P→S`, however the middle disappeared.
With both identities — the default view — the block is `PRIM LATTICE`, `PRIM`
and `OPS`, and no matrix at all.

**Decided — what a lattice row carries: one reading per distinct value, and never a right angle.**
This replaces the table of Bravais systems the notes carried. A length repeated
is a length the symmetry has fixed, and a right angle is what a reader assumes
of any angle not mentioned, so neither is worth the width; anything else is
exactly what tells this cell from the next one. The rule gives the table back
for every system that has a standard setting — hexagonal excepted, where it
writes the 120° out — and it does two things a table cannot:

- it reads a cell that is in no standard setting at all (a monoclinic prim whose
  unique axis is `a` says `α`, where a table keyed on "monoclinic" would have
  written `β` and said nothing true);
- it writes the primitive cell of a centred lattice as it stands (`a = 2.828,
  α = 60.00°` for an FCC prim), which has no standard shape at all — rhombohedral
  for a cubic F lattice, and worse for a body-centred tetragonal one.

Two values are the same value within CASM's own lattice tolerance, `1e-5`, which
is what decides the symmetry these readings are a consequence of and is fifty
times finer than the smallest difference either is written to. Lengths carry
three decimals and angles two.

**The lengths name no unit and the angles do.** A CASM structure file's lattice
vectors are numbers: Ångströms is what the converters that write them use, and
nothing in the format requires it — so writing `Å` here would put a claim on the
reading that the prim never made. The degree sign is a different thing and
stays, because the angle is *computed* from those numbers and could as well be
given in radians: it says which was chosen rather than asserting anything about
the file. The same rule is why the Markers section writes its highlight width
bare, and why the hover card writes `x_cart` bare.

**Decided — the conventional cell is a row of its own, and only for a centred lattice.**
The canvas left open which cell the parameters describe, since for a centred
lattice the quoted `a` is conventionally the conventional cell's and not the
prim's. Both are written, and each is named where it is written rather than
inside the reading: `PRIM LATTICE` and `CONV. LATTICE`, one under the other. A
lattice that is not centred has one cell and one row — the conventional cell of
an uncentred lattice *is* the prim cell, so there is nothing to tell apart.
(spglib will also restate an uncentred lattice in its standard setting, turning
a monoclinic β of 78.69° into 101.31°; that is the same cell and is not a row.)
The lattice point group sits on the `PRIM LATTICE` row and is not repeated: it
belongs to the lattice, which is one lattice however many cells of it are
written.

**Where the values come from.** Three sources, in the order a row prefers them:

1. **The named symmetry**, from the two routes added on 2026-08-21:
   `/prim/symmetry/` for the lattice point group, the prim's space group and the
   conventional cell — asked once per project, since none of it moves — and
   `/prim/supercell/symmetry/?T=` for one cell's factor group, asked for the unit
   cell and the supercell as the matrices settle. Both answer from the lattice
   alone; see the cost note below.
2. **A count of operations**, worked out in the browser: the equivalents response
   already carries every operation of the prim factor group as an integer matrix
   in the prim's own coordinates (`site_rep.matrix_frac`), and which of them a
   cell keeps is the test `T^-1 M_R T` integral. This costs one 3×3 product per
   operation and no request, so it follows the matrix as it is typed.
3. **Nothing**, before either has answered.

A named answer is used only for the matrix it answers — the responses are held
by that matrix — so while a newly typed cell's answer is on its way the row
reads the count, which is current, rather than the symbol of the cell before it,
which is not.

Checked against the worked example on 2026-08-20, and again against the running
server on 2026-08-21:

| Cell | `T` | ops | `spg_type` |
|------|-----|-----|------------|
| prim | `I` | 48 | `Fm-3m` (225), point group `m-3m` |
| conventional | `[[-1,1,1],[1,-1,1],[1,1,-1]]` | 48 | `Fm-3m` (225) |
| 2×1×1 of conventional | `[[-2,1,1],[2,-1,1],[2,1,-1]]` | 16 | `I4/mmm` (139), point group `4/mmm` |

Three things fall out of that:

- **spglib's symbols are ASCII** — `Fm-3m`, `m-3m` — and the block shows them as
  they arrive. The overbar form (`Fm3̅m`) is ours to render and the rule for
  writing it is still under review; see Notation.
- **A cell's factor group needs no `Supercell`.** It is the operations of the prim
  factor group that leave that cell's lattice invariant, which is a test on `T`
  alone, and only the symbol lookup needs a `SymGroup` with a lattice attached.
  The route is about 2 ms at any volume, where building a `Supercell` for the
  same question costs 3 ms at 1,000 unit cells and 103 ms at 27,000.
- **The lattice attached is the prim's, not the supercell's.** Those operations
  come with the prim's translations, and that is what decides the symbol: attach
  the superlattice instead and the 2×1×1 above reads `P4/mmm` (123) — the space
  group of a crystal having only the supercell's own translations, which is a
  different group. With the prim lattice attached it reads `I4/mmm`, which is
  what `Supercell.factor_group` gives.

**What the space group on the `UNIT` and `SUPER` rows means.** It is the space group of that cell's factor group — for the supercell, `G_S`: the operations of the prim factor group that leave the supercell lattice invariant, together with the prim's translations. It is a subgroup of the prim's space group, and it changes as the cell changes, which is what makes the row worth having.

In the worked example: the conventional cell of an FCC prim keeps all 48 operations, so `UNIT` reads `Fm-3m (225)` again — the same symbol as `PRIM`, and correctly so. The 2×1×1 supercell keeps 16, and an F-centred lattice carrying `4/mmm` is `I4/mmm (139)` in its own setting.

Where the rest comes from: shapes, volumes and the third matrix are arithmetic in the browser (`T_unit`, `M`, `T_unit · M`, and their determinants).

**The Supercell section header says nothing while the Summary block is present.** Every reading it could carry is already two inches above it. Done: the header carries no value, alone among the sections, and the wording that read it off the product of `T` and `Mult.` is in the history should the block ever leave the head of the rail.

Still open:

- **The rail scrolls, and the block does not follow it.** "Two inches above it" is
  true at the top of the rail and not at the bottom of a long one. If the silent
  Supercell header reads as a hole once the rail is long, the block is what
  should move — sticky at the head — rather than the header speaking again.

### The Supercell settings

**Unit cell type** — a select: `Primitive`, `Conventional`, `General`. This replaces resetting the matrix by hand: primitive is the identity, and general is the user's own matrix.

> **The conventional cell is now served.** `/prim/symmetry/` carries it for a
> centred lattice, as the integer matrix `T` with `C = P T` and as lattice
> vectors in the prim's own orientation, and it is lattice-only as required —
> spglib's dataset for the prim lattice alone, which builds no `Supercell`. The
> Summary block already reads it. What is left for this select is to set the
> matrix from it, and to disable the option for a prim whose lattice is not
> centred, where the conventional cell is the prim cell and the choice would do
> nothing.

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
- the Supercell section drawn with the old `T` and scalar `Mult.`; the redesigned one is on the "Supercell settings, redesigned" board;
- the Summary block drawn as a card with a Bravais table and one lattice row: it ships full-bleed on the rail, with a `CONV. LATTICE` row for a centred lattice, and one rule in place of the table — the board's own open question about which cell the parameters describe is answered above.
