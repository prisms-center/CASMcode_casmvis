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

The same rule applies to `prim → super`, which is now a matrix of its own and no longer a cell multiplied by a number: were the header ever to speak again, it would read the product and not the two factors.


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

**Built: the occupants. Not built: the vectors under them.** The occupant rows ship on both viewers; the vector rows wait on the equivalence question above, and the column takes them without moving when it is answered.

What shipped:

| | |
|---|---|
| `drawnOccupants.ts` | which occupants are drawn, one answer per viewer, types only so it can be tested |
| `OccupantLegend.tsx` | the box, rendered by both pages through `PrimStructureView` |
| `PrimStructureView` | one more optional prop, `legend`, alongside `siteExpansion`, `drawTable` and `siteSymmetry` |

**A row is a marker, not an occupant.** The legend is read backwards — from a marker on screen to what it means — so two things the drawing cannot tell apart are one row. Sites coloured by chemical name draw `Mg1` and `Mg2` alike, and the row is named `Mg`; coloured by occupant they are two shades and two rows. The `Equivalent sites` colouring gets no occupant rows at all: a dot there stands for an orbit, and pairing occupant names with orbit colours would be a key to a different drawing. That colouring's picker is shelved, so this is the answer waiting for it rather than a branch anyone reaches.

**A molecular occupant is not a marker.** It is drawn as its atoms, so on the enumerations viewer it takes one row per atom, named for the atom with the occupant after it: `C — CO.x`, `O — CO.x`. The same em dash the vector rows use, and for the same reason — it joins a label to what it belongs to. Repeated atoms are one row: an `O2` drawn as two O spheres is one marker.

**The order is the prim's, on both viewers.** The set is the drawing's, the order is not: walking a configuration's occupation gives the order the occupants were first met in, which changes with the configuration, and stepping through an enumeration would then shuffle the rows under the reader. Ordered by the prim's own `occ_dof`, a row stays where it is and only appears and disappears.

**Placement is bottom left**, 16 px in, on the ground the hover card uses. The gizmo and the `a, b, c` dials already stand along the bottom right, and the hover card appears over the atom the pointer is on, which is oftener near the middle. It takes no pointer events: the view is dragged to rotate and scrolled to zoom, and a box that swallowed either would be a dead patch inside the control.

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

**How the state is written is shared; what it says is not.** The enumerations
viewer copies and restores its own view the same way, so the layout a state is
written in and the readers that take it back are one module, `viewStateText.ts`,
and `primViewState.ts` names the groups this view has. The split was made when
the second viewer wanted them, not before — and the two states stay separate
because they name different things: that one has a configuration in it and no
`symmetry` or `applied`. See the bar decision in
`Enumerations_viewer_design.md`.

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

**Opening another prim leaves the page as a reload of it would.** That is the
whole of the rule for changing project, and it is the second one written: the
first sorted the settings into those that belong to the crystal and those that
belong to the view, kept the second sort, and was wrong in the way such lists
are always wrong — it was already out of date when it was written, and a
setting added later would not have been in it. This one needs no list. The page
is keyed by the project, so react drops it and builds it again, and every
setting, every answer from the server and every open section are at their
defaults because they have never been anything else.

What it costs is the sections a reader had open and the fold on the Summary
block: those go too, since a reload closes them. What it settles, besides the
supercell matrix that was carrying across, is the older crash this document
already records — the previous prim's answers being read against the next
prim's basis. There is no longer a moment at which the two exist together.

**One thing crosses, because it was asked for.** A state pasted from another
project sends the view to that project and is restored there; it is handed over
outside the page, with the text that was pasted, and the box opens on the other
side with the text back in it and what came of it written underneath. A reader
who pressed RESTORE is owed an answer, and the page they pressed it on is gone.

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

**Every symbol on the Summary block says which group it is.** A Hermann-Mauguin
symbol names a *type*, and the block is a column of them: in the FCC worked
example `m-3m` stands on four rows and `Fm-3m (225)` on three, as seven
different groups of one crystal. So each symbol carries a hover naming its
group in CASM's own words, over a line saying what that group's operations are.

| Row | The value | The reading beside it |
|-----|-----------|-----------------------|
| `PRIM LATTICE` | the parameters — no hover, being no group | prim lattice point group, *ignoring the basis* |
| `CONV. LATTICE` | the parameters — no hover | (nothing) |
| `PRIM` | prim factor group | prim crystal point group |
| `UNIT` | unit cell factor group | unit cell crystal point group |
| `SUPER` | supercell factor group | supercell crystal point group |

The hovers follow the readings and not the columns, since the readings slide:
where spglib has declined the space group and the point group has moved left
into the value, the value hovers as the crystal point group and the count that
has taken the column beside it hovers as the factor group it counts.

The target is the symbol and not the row — the two columns of a row are two
different groups, and a hover answering from anywhere on the row would answer
for whichever of them the pointer was not on. `cursor: help` is the only mark a
symbol carries: an underline or a tint would be read as saying something about
the symmetry rather than about the page.

**Factor group and space group are one symmetry counted two ways, and the
`PRIM` row says so as it names its own group.** This was the open question, and
the answer is not a rule written beside every symbol: it is the wording of the
one hover where it belongs. `PRIM` reads *the representative symmetry operations
of the infinite space group, modulo primitive cell lattice translations*, which
names the infinite group, says what has been divided out of it, and thereby
accounts for the space group symbol on the row — `Fm-3m (225)` — without
stopping to say that a symbol is what it is.

Nothing repeats it. `UNIT` and `SUPER` say only which operations of the prim's
group they keep, which is what is theirs to say; a fact about what a factor
group *is* is a fact about all three, and a reader who meets it three times down
one column is being told something rather than answered. Every hover on the
block is one line under a name, and that is the whole shape of them.

The point group hovers need no such line either. The crystal point group is the
same size as the factor group beside it — an operation's translation is settled
by its rotation part once the lattice translations are divided out, so no two
operations of a factor group share one — which is why what the two readings of
a row tell apart is the symbol and never the count, and why either of them
falls back to the same count when it has no name yet.

The names are CASM's throughout, so that a reader who goes from here to the API
or the docs meets the same words: prim factor group, supercell factor group,
prim lattice point group, crystal point group. The unit cell has no name of its
own in CASM, being a supercell of the prim like any other, and takes the one the
block gives it.

**The presses in the bar are grouped, and the group carries the noun.** The
right of the bar is two named clusters, each an eyebrow with a rule running out
to the width of the presses beneath it — the same eyebrow the prim's name wears
at the other end of the bar:

```
VIEW ─────────────────────    STATE ──────────
[ PERSP | ORTHO ] [ RESET ]   [ COPY ] [ PASTE ]
```

This renames the three caps the entries above call `RESET VIEW`, `COPY STATE`
and `RESTORE`. They said their noun twice between them and a cap has room for
one word, so the noun goes up into the label and each press keeps its verb,
which is what a reader looking for one of them is looking for. What separates
one group from the next is the gap, at twice the gap inside either; no box is
drawn around a group, since the presses already have outlines and a second one
around them would be the loudest thing over the drawing.

`PASTE` is what `RESTORE` was, and it still opens the box rather than reaching
for the clipboard — that is the decision above about the permission the page
does not have, and the strip's own placeholder and note say what to do next:
*paste a state here, then press PASTE again*.

**Each press says what it does.** A cap is one word, which is room for what it
is called and none for what it does, so each carries a hover as the chips
beside them do.

| Cap | Hover |
|-----|-------|
| `PERSP` | draw in perspective, so a cell shrinks with distance |
| `ORTHO` | draw without perspective, so equal lengths stay equal |
| `RESET` | reset to the default camera position |
| `COPY` | copy viewer state to the clipboard |
| `PASTE` | paste viewer state |

The two halves of the toggle say what the choice does to the drawing rather
than naming the projection again, the label being the name already.

`RESET` names the camera, because that is the whole of what it moves and the
rail's own settings are what a reader would fear for. The default position it
returns to is worked out and not stored — the view aims along its initial
direction and backs off far enough to hold whatever is drawn — so a 4×4×4
supercell comes back further out than a prim does.

The two under `STATE` do not name the state again, their group having just
named it.


## To design

### Rotating the view, always reachable

*Built on 2026-08-22. What follows is what it does, with the reasoning that
settled each part; where a question was open, the answer is marked **Decided**.*

Rotating the view was only available inside the Projection axes section, which
meant opening the eighth section of a rail whose other seven are about what is
drawn rather than about where it is looked at from. It is reachable at all
times now — a small cluster near the view rather than a setting to open — and
the Projection axes section no longer carries it.

It rotates about one of five bases, and the basis is part of the control:

| Basis | What it turns about |
|-------|---------------------|
| `b1, b2, b3` | the view axes |
| `a, b, c` | the primitive lattice vectors |
| `a', b', c'` | the unit cell lattice vectors |
| `A, B, C` | the supercell lattice vectors |
| `x, y, z` | the Cartesian axes |

The view's own axes come first — a turn about the screen is the one asked for
most and needs no cell at all — then the three lattices from the smallest cell
out, and the Cartesian axes last: the frame the readout numbers are in, which
is the crystal's only by accident. The prim's vectors are the crystal's own and
never move; the unit cell's and the supercell's are the cells as they are
drawn, and turn as operations are applied. A basis whose cell has not arrived,
or whose vectors are flat under a supercell being typed, cannot be chosen, and
one that goes away under the pointer takes the row back to the view's own axes.

**It sits in a row of its own beneath the view**, above the line that reads the translation — the cluster keeps the shape it had under the orientation dial, and stops covering the drawing. It costs the view column 54 px: 30 px controls in a 46 px row, and 8 px of air above it. The notes said 34, which was the strip drawn at the scale of the mock rather than at size. The header and a floating strip were the alternatives; both are kept on the canvas, dimmed.

Three sections, divided by hairlines:

| Section | Holds |
|---------|-------|
| about what | the basis the axes belong to: the view axes, any of the three lattices, or the Cartesian axes |
| which way | a pair of buttons per axis, turning the view in the two senses by the step |
| by how much | one field, `10°` as it opens, with its own arrows |

**Decided — no preset steps.** The notes carried `15° · 45° · 90°` as shortcuts
into the field beside them. They are gone: three presses that only fill a box
are three presses to read past on a row that already holds a select and six
buttons, and the field with an arrow on it reaches any of the three in as few
presses as picking one does.

**Decided — a degree an arrow, and a hundredth of one by typing.** The arrows
step by exactly one degree and keep whatever fraction is already there, so
`0.05°` steps to `1.05°` rather than snapping to a whole number. Typing reaches
`0.01°`, for lining a drawing up with a figure it is going next to; `0` is not
a turn at all and clamps back to the floor, and anything past a whole turn
clamps to `360°`. The arrows the user agent puts on a number field step by
whatever `step` says and snap to it, which is why the field draws its own.

A press is always taken from the axes the camera has *now* — the mouse turns
the view between presses, and a step taken from where the last one left off
would jump.

**A press moves the camera, and the drawing therefore moves the other way.**
The camera is carried right-handed about the axis named, as a rigid body: its
position orbits the line through the point it is looking at, and its up vector
comes with it. Nothing in the crystal moves. What a reader sees is the
*opposite* sense, since the camera went one way and the drawing stayed put — so
`↻` turns the picture clockwise seen from the tip of the axis named, while the
camera itself has swung anticlockwise about it. The buttons are labelled for
what is seen, which is the only one of the two a reader can check.

Nothing about the crystal moves: this aims the camera, and is not an operation applied to the structure. That is why the row sits *over* the translation line and not in it — the two are separate accounts, and the line below says how far the atoms have been carried.

**Decided — the bases are a select, and the row does not share the
translation line.** A cycle would be one press to the next basis and four to
the one wanted, and it would never say what the other four are; the select
names all five at once and is what the axis labels beside it are read against.
And the line below is a reading where this is a control — a control sharing a
line with a reading is a row that changes width every time the reading does.

**What a turn goes about is the point the camera looks at**, which is also the
point at the middle of the drawing — the two are the same thing, since the
camera is aimed at it. It starts at the centre of the block of cells, not at
the Cartesian origin: for the FCC prim that is ½(a + b + c), some 3.5 Å away
from the atom at the origin. A turn never moves it, and a pan is the only
thing that does.

That matters because it decides what holds still. Turning about `a` fixes the
*direction* of `a`; pivoting on a point fixes a *point*. A line needs both, so
the drawn `a` axis holds still only when the pivot lies on it — which, since
the lattice vectors are drawn from the origin, means the origin, or an atom
along `a` from it.

**Decided — double-click a site to set the pivot, and double-click past every
atom to put it back.** The line under the drawing says so:
`double-click to set the rotation pivot`. The view pans so the site picked
sits at the middle, which is the whole of the feedback the gesture needs: the
pivot is the middle of the view, so putting it there is showing it.

Double-click and not a single click, for two reasons. A single click is the
scarcer gesture — nothing on a site answers a click today, and picking a site
to highlight it is the obvious thing to want that gesture for later. And
double-click to recentre is what CAD viewers already bind: Fusion, Onshape and
SketchUp all take it. The cost is that a gesture nobody can see has to be
written down, which is what the line under the drawing is for.

The pointer is a **crosshair** over a site and the ordinary arrow elsewhere. Not
the hand: a hand says a single press does something, and here one does not.

**A drag is guarded against, because the library does not guard it.**
react-three-fiber fires a click handler on whatever was under the pointer when
it went *down*, however far it travelled before coming up — its own distance
check covers only the path where nothing was hit. Atoms are large on screen, so
an orbit drag that began and ended on one could otherwise move the pivot in the
middle of the drag. The handler drops anything that travelled more than
`CLICK_SLOP` = 4 px. Four and not the library's two: an ordinary double-click
is a pixel or so and a shaky hand a few more, while a drag meant as a drag is
tens — and a double-click that silently does nothing reads as the feature being
broken, where a nudge that recenters is one press of `RESET` away.

**Decided — cell line intersections are not pivot points.** They were wanted
for the same reason the origin is: a lattice point is where the symmetry lives.
Three things against. They are not objects — the cell lines are `Line`
primitives, so a ray returns a point *along* a line and never a crossing, and
picking one would mean invisible proxies at every corner. Those proxies land on
a hit test the view already treats as expensive: `InstancedMesh.raycast` walks
every instance with no acceleration structure, which is why hovering is turned
off above `HOVER_LIMIT` sites at all. And they are ambiguous on screen, since
corners at different depths cross in projection — a reader would double-click
the crossing they can see and get the corner behind it. Atoms have none of
these problems: they are solid, they occlude, and they are already picked.

What they would have been most wanted for is the origin, and a press that names
the origin outright serves that better than aiming at it does.

**Deferred — the point a symmetry element is drawn through.** A good pivot, and
the right way in is the drawn element itself rather than a general set of
pickable points: the element is only on screen while the Symmetry section is
showing one, and a pivot target that comes and goes with an unrelated setting
is a surprise.

**The enumerations viewer renders the same row**, in the same place and with the
same five bases; what its three lattices are, and why the row there has no
translation line to sit over, is in `Enumerations_viewer_design.md`.

### The Summary block

*Built on 2026-08-21. What follows is what it does, with the reasoning that
settled each part; where a question was open, the answer is marked **Decided**.*

A block at the head of the rail, above `Settings`, titled **Summary**. It holds the lattices the drawing is built from and the transformations between them, and it folds — the third column below says which rows are behind the fold:

| Row | Carries | Shut |
|-----|---------|------|
| `PRIM LATTICE` | the parameters of the primitive cell, and the lattice point group | shown |
| `CONV. LATTICE` | the parameters of the conventional cell, for a centred lattice | shown |
| `PRIM` | the space group, and the crystal point group | shown |
| `UNIT` | the space group of the unit cell's factor group, and its crystal point group | shown |
| `SUPER` | the space group of the supercell factor group, and its crystal point group | shown |
| `P→U` | the prim → unit cell matrix, and `4 prim / unit` | folded |
| `U→S` | the unit cell → supercell matrix, and `2 unit / super` | folded |
| `P→S` | the prim → supercell matrix, and `8 prim / super` | folded |
| `OPS` | how many operations are in the supercell factor group | shown |

Volumes are written as a ratio — `N x / y`, "N x per y" — which names both cells and reads the same on a row of the block as in a chip above the drawing.

It is drawn full-bleed on the rail rather than as the card the board shows: the
rail is one column with two titled regions, `SUMMARY` and `SETTINGS`, each an
eyebrow over rows raised off the rail's ground. A card at the head of a list of
full-width sections reads as something that arrived from elsewhere.

**Decided — nothing the settings can change may change how tall the block is.**

This replaces the collapse rule the notes carried, which dropped a cell equal to
the one before it and the identity relating them — the `UNIT` row and two
matrices went whenever prim → unit was the identity, and about 90 px of rail
came back. It was right about the rail and wrong about the column. The Supercell
settings that drive most of this block are *below* it: a row appearing as a
matrix is typed moves the very spinner that was pressed, and a second press
lands on whatever slid under the pointer — a section header, which opens or
closes. Repeated presses are the ordinary way to use a spinner, so this was the
ordinary case and not a corner.

So every row the settings can reach is drawn whatever it says. `P→U` is written
out as an identity when the unit cell is the prim, and `SUPER` repeats `PRIM`
when the prim is what is drawn: an identity nobody typed is worth less than a
rail that stays still. What is left to vary is what the *prim* decides — how
many lattice parameters there are to write, and whether the lattice has a
conventional cell of its own — and a change of prim reloads every answer on the
page anyway.

**The block earns that height back by folding, and the reader works the fold.**
What folds is the three transformations, and nothing else. Every row that names
a cell stays: watching a space group change as a matrix is typed is what the
block is watched for, and the transformations are the rows worth the trade —
three lines each, and the matrix itself is in the settings a few inches below.

The head is the whole control, as a section's header is, and carries the same
chevron: pointing along the rail while shut, up and in the accent while open. It
carries no reading. One was tried — the volume of what is drawn, `8 prim /
super` — and taken off: the size is on the `P→S` row and in the settings under
it, and a head that reads out something none of its own rows carry is a third
place to keep the same number.

**A row that has ever been named keeps its reading until the next answer
replaces it.** Pressing a spinner steps the matrix once per press, and each
press starts the quarter-second wait over. A row that dropped to its count
(`12 ops`) in between would churn between two shapes of reading for as long as
the pressing lasted, so instead it holds: a cell or two behind while a spinner
is going, and settled a quarter of a second after it stops. Holding is safe
because an answer is always followed by another — every change of either matrix
sends a request, and a request that fails clears what was named — so the count
is what a row says when *nothing* has named it, and not something it passes
through on the way.

The first attempt at this kept a flag that said an answer was coming, and set it
in an effect. React runs those after the browser has painted, so the first frame
of every press was drawn with the flag still down and the count in the row —
which is the flicker the rule above is written to prevent. Nothing about the
holding is state now; it is all decided while the row is rendered.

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

1. **The named symmetry**, from the two routes added on 2026-08-21, held through
   a burst of presses as above:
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

The two cells are asked for together and land together, so the `UNIT` and
`SUPER` rows never disagree about which matrices they describe.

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
  should move — sticky at the head — rather than the header speaking again. The
  fold makes this less pressing: shut, the block is short enough that the
  Supercell section is rarely far from it.

### The Supercell settings

**Built.** The scalar `Mult.` is gone and the section sets two integer matrices, `prim → unit` and one of the two supercell transformations. The third follows from them, and the arithmetic between the three is in `supercellMatrices.ts`.

**Unit cell type** — a select: `Primitive`, `Conventional`, `General`. This replaces resetting the matrix by hand: primitive is the identity, and general is the user's own matrix. `Conventional` is disabled for a prim whose lattice is not centred, where the conventional cell is the prim cell and the choice would do nothing.

> **The conventional cell is served.** `/prim/symmetry/` carries it for a
> centred lattice, as the integer matrix `T` with `C = P T` and as lattice
> vectors in the prim's own orientation, and it is lattice-only as required —
> spglib's dataset for the prim lattice alone, which builds no `Supercell`.

**Prim → unit** is drawn under it. It is editable only for `General`, and only then does it carry an `ENTRIES` toggle and a `MAKE CANONICAL` of its own. For `Primitive` it is not drawn at all; for `Conventional` it is drawn but held. A unit cell is a supercell of the prim like any other, so it is typed under the same control and the same constraints the supercell is, and there are two `ENTRIES` toggles in the section — each directly over the matrix it governs, and neither reaching the other.

**Both supercell transformations are always drawn.** A `SET` toggle chooses which one is being edited — `unit → super` or `prim → super`; the other reads as a result that follows. Beside it, a mode toggle in the shape of `PERSP | ORTHO`:

| Mode | What is editable |
|------|------------------|
| `×n` | the three diagonal entries, linked — typing one types all three |
| `diag` | the diagonal; the off-diagonals are held at zero |
| `3×3` | every entry |

Choosing a narrower mode narrows the matrix on the press rather than waiting to be typed into: a zero on screen that the drawing is not using is the settings saying something untrue. Widening changes nothing.

**The labels are read, not just found.** `PRIM → UNIT`, `SET`, `ENTRIES` and the Copy beside each label are one step up in size and one step darker than the rail's own `SETTINGS` eyebrow: that eyebrow names the rail once and is not meant to be read again, while these name which of three matrices is under the pointer and are read every time one is typed. A rule divides the two halves of the section — the cell the drawing is read in, above; the supercell drawn in it, below — because a section this tall wants somewhere for the eye to stop more than it wants two more headings, and both halves already name themselves.

**An entry is either typed into or read, never both.** What is read — the matrix the toggle is not on, the entries a mode does not offer, every entry of a cell the page decided — is drawn as the Summary block draws one, plain and quiet, and not as a greyed-out box: a box says something could be typed there. That is also what lets a matrix of fractions be shown at all. The whole block is nine entries tall whichever mode is in force, so switching never moves what is under it.

**`MAKE CANONICAL`** acts on `prim → super`, because that is the matrix CASM defines a canonical form for, and the answer lands in whichever box is being set — so `unit → super` is rewritten and the pair still agrees with `prim → unit`. **`MAKE RIGHT-HANDED`** acts on the same cell, and does it by negating whichever matrix is being typed: `P→S` is `P→U` times `U→S`, so negating either factor negates the product.

**Copy** sits beside every 3×3 label and returns the matrix as JSON in CASM's row order — `[[-2, 1, 1], [2, -1, 1], [2, 1, -1]]` — ready to paste into a CASM input file. That example is the worked one: the conventional cell of an FCC prim, doubled along its first vector.

**What each matrix comes to is written beside its label** — `4 prim / unit` — in the same words the Summary block uses on the rows these fields set. The two do say it twice, and deliberately: the block is a reading of the whole drawing, and this is the answer to the entry just typed, at the place it was typed, where a reader watching the volume change should not have to look up the rail for it.

A count that is not whole is written as a fraction, in the settings and on the block alike: a supercell smaller than the cell it is read in says `1/4 unit / super`. Two slashes in one reading is not ideal and is still the honest one — the first is the ratio's own word and the second is "per" — while rounding the count would say the supercell holds a number of cells it does not.

### What the two matrices decide

> **Decided — the equivalents and the applied operations are the supercell's.**
> Both were asked about `prim → unit`, which was right while `unit → super` was
> a scalar: the orbits of `T` and of `T m` correspond, so touring one toured
> the other. They part company the moment `unit → super` can be sheared, and
> the tour would then walk the orientations of a cell nobody is looking at —
> one of them, for a primitive unit cell. Both now ask about `prim → super`.

An applied operation turns **both** matrices and leaves `unit → super` alone. The operation turns the crystal and the cells the drawing is read in go with it — `U' = R U` is what keeps the unit cell outline around the atoms it held, and `S' = R S` is the image supercell the answer already names — while how many unit cells the supercell is does not move at all, since `S' = R U M = U' M`. So the settings under the toggle keep their shape through a step, and the unit cell type still reads true: the image of a primitive cell is a primitive cell, written in turned coordinates.

Stepping to an equivalent is the other way round: it is a different supercell of the same crystal, nothing has been carried anywhere, and the unit cell stays where it is.

> **Decided — `unit → super` may read as a fraction.**
> It is `prim → unit` inverted against `prim → super`, and a supercell typed
> straight into `prim → super` need be no whole number of the unit cells it is
> being read in. Half a cell along one vector is a true reading of what was
> typed, and it is written as a fraction — `1/2`, `-3/4` — rather than rounded
> into a lie or refused as it was typed. Everything the drawing is made from
> stays exact: `prim → super` is what the server is asked about, and it is
> either typed itself or a product of two integer matrices.
>
> Only `prim → super` can hold such a supercell, so a supercell the page was
> *handed* — a step to an equivalent, a canonical form — moves the toggle there
> rather than rounding itself into a cell nobody asked for.

> **Decided — a fractional `unit → super` takes the unit cell outline away.**
> `Cell lines` offers `Unit cells` only while the supercell is a whole number
> of them, and a view already set that way is moved to `Supercell only` when
> the matrix stops being one. Half a cell along a vector is not a cell the
> drawing is made of, and an outline of them would be a grid laid over the
> atoms rather than the cells they fill. The choice comes back, undisabled, the
> moment the matrix does. Nothing is forgotten in the move: both settings ask
> the server to bring the sites inside the supercell, so it is the same
> question and the same atoms, and a state pasted with operations applied keeps
> them.

> **Decided — the unit cells outlined are the ones the atoms are in.**
> `box(n)` cannot describe them once `unit → super` is a full matrix, and the
> obvious replacement — the cells whose own corner falls inside the supercell —
> is `det(U→S)` of them and the right volume, but it is not the region the
> atoms fill unless `U→S` is diagonal: a sheared supercell is a slanted
> parallelepiped, and the cells of a lattice never tile one. The atoms settle
> it, through the `cellsHolding` that `drawnCells.ts` was written for and that
> the primitive-cell outline already argues for: every atom is in the cell it
> is inside of, so no atom is outside the cells drawn and no cell is drawn
> empty, and for a repeat count it gives back exactly the block it replaces.
> The periodic images are left out of the question — an image sits at the far
> face of a cell it does not belong to, and counting one would draw a shell of
> empty cells around the block.

**The state text carries the two matrices and nothing about how they were typed.** `supercell` is `prim_to_unit` and `prim_to_super`; `unit → super` follows from them, and which box the `SET` toggle was on, how much of it the mode offered, and which kind of unit cell was chosen are all worked out afresh when a state is put on — as they are when the page opens. A mode read back from text could contradict the matrix under it, and this cannot. A state written before `unit → super` was a matrix carries `transformation` and a scalar `mult`; both are still read, and they name the same two cells.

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
