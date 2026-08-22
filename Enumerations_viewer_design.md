# The Enumerations viewer — design notes

A working document for the react Enumerations viewer
(`/project/:proj_id/enum/react/vis`), the second viewer built on the parts the
prim viewer established.

It is a companion to `Prim_viewer_design.md`, not a replacement: everything that
document settles — the two-pane layout, the settings rail, the Summary block,
the wording of a closed section, the chips and the bar above the drawing, the
face and the ground the view sits on — holds here unchanged and is not restated.
**Where this document is silent, the prim viewer's decision applies.** What
follows is only what a *configuration* raises that a prim does not.


## The shape of it

A configuration is a prim with occupants on the sites. That sentence is the
whole architecture, and three things follow from it:

| | Where it comes from |
|---|---|
| the lattice and basis | `/prim/` — the same call the prim viewer makes |
| which cells are drawn, where their sites sit, which images close them | `/prim/supercell/?T=` — unchanged, and cached server-side by `T`, so the two viewers share both the code and the cache |
| which occupant is on each site | `/enum/{id}/configurations/?supercell_name=` — new, and the only new thing |

So the enumerations page is short: it fetches an occupation, turns it into a
draw table and a site expansion (`configurationDrawing.ts`), and hands those to
the same `PrimStructureView` the prim viewer uses. Nothing about occupation
reaches the view, and nothing about drawing reaches the enumeration routes.


## Where it stands

*Read this first; the decisions below say why, not whether.* Last brought up to
date 2026-08-22.

### Served

`casm/vis/api/enum.py`, on `CASMcode_project` branch `2.X_alloy_vis`. The prim
routes are untouched and do all the geometry.

| Route | Gives |
|-------|-------|
| `…/enum/{id}/supercells/?source=` | every supercell of a collection: name, `T`, volume, site count, configuration count |
| `…/enum/{id}/configurations/?source=&supercell_name=&offset=&limit=` | one supercell's configurations, or — with no `supercell_name` — the whole collection flat and in order, each row naming its own cell |
| `…/enum/{id}/configuration/symmetry/?configuration_id=&supercell_name=&source=` | one configuration's own factor group, its asymmetric units, and which unit each site is in |

All three take `source=set|list`. The first two page through `offset`/`limit`
and report `total`; the third answers one configuration at a time and is not
folded into the listing, because a listing can hold thousands of configurations
and this costs real work per configuration where an occupation costs none. The
index behind them is built in one pass and cached per (project, enumeration,
source), and the symmetry route additionally caches the `Supercell` by its
matrix — so stepping through one supercell pays for the cell once.

The symmetry route refuses a configuration above `MAX_SYMMETRY_SITES` (1000)
with a 422: finding a configuration's factor group is quadratic in the cell.

### Built

| | |
|---|---|
| **Route** | `/project/:proj_id/enum/react/vis`, with a sidebar entry |
| **App bar** | project · enumeration · source |
| **Above the drawing** | the configuration's name with its `N sites` / `N highlighted` chips beside it; `VIEW` (`PERSP \| ORTHO`, `RESET`) and `STATE` (`COPY`, `PASTE`) as named groups at the far edge |
| **Copy and restore** | the whole view as JSON, the configuration included, in a strip that opens under the bar |
| **Choosing one** | supercell (a set only) · page · configuration · stepper · `n of N` |
| **Summary block** | lattice rows, `P→U` / `U→S` / `P→S`, volumes as ratios — symmetry rows silent, see below |
| **Rail** | Highlighting · Markers · Occupants · Repetition · View options · Background grid · Projection axes |
| **Drawing** | occupation drives colour; molecules expand to atoms; vacancies drawn or hidden; periodic images; occupation and block always shown as a matched pair |
| **Under the drawing** | the row that turns the view: a basis, a pair of presses per axis, and how far one press goes |
| **Symmetry per site** | the configuration's own asymmetric units and site point groups, from the route above — highlighted by, and named on the hover card |
| **Legend** | one marker and one name per occupant drawn, molecules by their atoms — the vector rows under it are not built |

Shared with the prim viewer rather than copied: `PrimStructureView`,
`SettingsPanel`, `SummaryBlock`, `primSummary`, `ProjectionAxesControl`,
`RotationControl`, `rotationBasis`, `MarkersSettings`, `primViewChips`,
`primViewChrome`, `viewStateText`, and the whole `/prim/supercell/` geometry
path including its server-side cache.

`MarkersSettings` is the whole Markers section and not just its parts: the
three settings are about how a marker is *drawn* and not about what it stands
for, so nothing in it is a configuration's. It was two copies until they had
drifted apart in their slider props. See the Markers decision in
`Prim_viewer_design.md`.

New and shared-in-principle, for the viewers that come after this one:

| Module | Holds |
|--------|-------|
| `enumGeometry.ts` | the three routes above |
| `primOccupants.ts` | what each occupant is made of, parsed from the prim's own JSON |
| `configurationDrawing.ts` | an occupation and a symmetry answer → a draw table, a site expansion, and a per-site symmetry label |
| `configurationSymmetry.ts` | what a configuration may be highlighted by, and whether a symmetry answer may be shown against it |
| `drawnOccupants.ts`, `OccupantLegend.tsx` | which occupants a drawing shows, and the box in the corner that names them |
| `siteAttributes.ts`, `speciesColors.ts` | split out of `primGeometry.ts` so they load without axios |
| `enumViewState.ts` | the whole view as text, to copy out and paste back |
| `enumNames.ts` | naming a configuration and splitting a name back up — split out of `enumGeometry.ts` for the axios reason |
| `viewStateText.ts` | the layout a state is written in and the readers that take it back, shared with the prim viewer |

`configurationSymmetry.ts` is split from `enumGeometry.ts` for the reason
`siteAttributes.ts` is split from `primGeometry.ts`: `configurationDrawing.ts`
needs it, and that module is kept loadable without axios so it can be tested on
its own.

`PrimStructureView` gained exactly four optional props — `siteExpansion`,
`drawTable`, `siteSymmetry` and `legend` — and knows nothing about occupation
or about configurations. That is the seam a third viewer should use. `legend`
is rows and not a node: where the legend goes is a property of the view's own
corners, which already have the gizmo and the dials in one of them.

### Not built

| | Why it matters |
|---|---|
| **Symmetry section** | the largest gap; the prim viewer's whole section has no counterpart. The route that would drive it now exists — `n_factor_group_operations` is the configuration's own group order — and applying an operation is still to be built |
| **Summary symmetry rows** | `/prim/symmetry/` and `/prim/supercell/symmetry/` are not called here, so `PRIM` / `SUPER` / `OPS` stay blank. The configuration's own group order is in hand and has no row of its own yet |
| **Legend's lattice vector rows** | the occupant rows ship; the `a, b, c — prim` rows under them wait on what decides vector equivalence, which is open in `Prim_viewer_design.md` |
| **Deep links** | read on mount only, and never written back |

### Not exercised

**Vacancies and molecular occupants are covered by fixed cases in
`configurationDrawing.test.ts` and have never been seen on screen.** No
enumeration exists for a prim that has either: of the registered projects only
MgCd_o and SiGe_occ have enumerations at all, and both are simple binaries.
Anything that depends on those two paths should be treated as unverified.

Also unresolved there: `PrimResponse.species` is keyed by the *occupants'*
chemical names, so a molecule's own atoms have no colour of their own and are
drawn as shades of the molecule. See the occupant rules below.

**Two of the symmetry route's answers have never been seen on screen either,
for the same reason — no data reaches them.** No configuration in any
registered enumeration is non-primitive (all of MgCd_o's and SiGe_occ's are
canonical and primitive), so the `is_primitive` note has only been read in the
code; and the largest supercell anywhere here is sixteen sites, so the route's
1000-site refusal cannot be provoked by choosing a configuration. The refusal
*path* was exercised by stopping the API server between two steps, which takes
the same branch, and both are covered by fixed cases.

## Decisions

### Everything per-site is in CASM's linear site index order

One convention, end to end: **sublattice-major, `b * n_unitcells + c`**. It is
what `libcasm.configuration.Supercell` uses, so a configuration's occupation,
`/prim/supercell/`'s `site_lattice_points`, and the order `makeDrawnSites`
walks the block in are all the same sequence, and a per-site array crosses the
wire in either direction without rearrangement.

The drawing would rather have the other one. Laying the basis down once per
lattice point is the natural way to draw a block, and that is cell-major,
`c * n_basis + b` — which is what the server produced and the browser walked
until this was settled. Two orderings, each locally sensible, meeting at one
undocumented seam; the occupation was read across it the wrong way and drew a
permuted configuration for as long as the viewer had existed.

CASM's order wins for three reasons, none of them about drawing: **a whole
sublattice is a contiguous block in it**, which is what the operations acting
on sets of equivalent sites want; anything sent *back* to the server is already
in the order CASM expects; and a developer who knows CASM does not have to hold
a second convention in mind to read this code.

What the single convention deliberately does **not** buy is positional pairing.
The block on screen is not the supercell — it may repeat the configuration's
cell, and it carries periodic images belonging to no cell of it — so the walk's
own position is not an index into any per-site array. A site is addressed by
`(sublattice, lattice point)` and its entry found by carrying that point back
inside, which answers for a repeat and an image alike. `SiteExpansion` takes
exactly that pair and is given no index, so the positional shortcut cannot be
written by accident.

Pinned against CASM rather than against itself, on both sides:
`tests/vis/test_prim_site_order.py` holds the server to
`Supercell.site_index_converter`, and `configurationDrawing.reference.test.ts`
holds the browser to it through `tools/occupation_index_reference.py`.

### The configuration's cell is the unit cell of the Summary chain

The prim viewer's Summary block reads a chain `PRIM → UNIT → SUPER`, with `P→U`
the matrix typed into the Supercell section and `U→S` the multiplier.

A configuration slots into that chain with nothing changed: **`P→U` is the cell
the configuration was enumerated in**, and **`U→S` is the repetition this page
adds**. `primSummary` is reused as it stands, including its rule that a cell
equal to the one before it is not written twice — so with no repetition the
block reads `PRIM`, `SUPER` and `P→S`, which is right, because the block on
screen *is* the configuration's cell.

That reuse is the strongest evidence the two viewers are the same viewer. It was
not designed for this; it fell out.

### The Supercell section becomes Repetition

The prim viewer's Supercell section *sets* the cell. Here the cell is the
configuration's own and is not a setting at all — a configuration exists in one
supercell and choosing a different one means choosing a different configuration.

What is left worth setting is how many copies to draw, so the section is titled
**Repetition** and carries only that. It keeps the three modes the redesigned
Supercell settings are to have (`×n`, `diag`, `3×3`) and for the same reason:
most repetitions are one number, and the ones that are not are worth nine.

Its closed header reads the number of cells (`8 cells`) and says nothing at
`×1`, following the rule that a section whose default is *nothing chosen* stays
silent.

### The bar is the prim viewer's bar, and its state carries a configuration

The two viewers' bars had drifted into two different shapes for the same three
jobs — say what is on screen, say how much of it is drawn, and hold what acts
on all of it — so this one is now laid out as the prim viewer's is.

```
CONFIGURATION                    VIEW ─────────────────   STATE ──────────
SCEL4_2_2_1_0_1_0/3  [8 sites]   [ PERSP | ORTHO ] [ RESET ]  [ COPY ] [ PASTE ]
```

**The chips sit beside the name, not across the bar from it.** They count what
is drawn *of this configuration*, so they belong to the subject and read as a
second line of it. Pushed to the far edge they were flush against the caps and
read as another group of presses — a row of outlined pills, half of which do
nothing when clicked. They also say nothing while there is no configuration:
`0 sites` before one has loaded is a count of a drawing that was never asked
for, which is the rule the prim viewer's bar already followed.

**The presses are two named groups**, the eyebrow carrying the noun and each cap
keeping its verb. That is the prim viewer's decision and its reasoning is
recorded there; what it renames here is `RESET VIEW`, which becomes `RESET`
under `VIEW`.

**`COPY` and `PASTE` are new, and the state they carry names a configuration.**
This is the one group where the two viewers' states genuinely differ. A prim is
the project's and the route names it; a configuration is one row of one listing
of one enumeration, and none of that is in the route — so the state carries the
enumeration, whether it is being read as a set or as a list, and the
configuration's own full name.

*The name, and not the three fields it is made of.* `SCEL4_2_2_1_0_1_0/3` is
what a reader recognises, what the bar above the drawing already shows, and what
they would type; the supercell and the id are split back out of it when the
state is put on. A name that will not split is refused before anything is
applied, which is the point of splitting it in the reader rather than in the
page: a bare `3` would otherwise be taken as a name, find nothing, and look like
a configuration that had gone missing.

*The repetition carries its matrix and not its mode.* The three caps above the
boxes are worked out afresh from the matrix, exactly as the prim viewer's
Supercell settings do it and for the same reason — a mode read back from a text
could contradict the matrix under it, and a mode computed from it cannot. The
configuration's own cell `P→U` is not in the state at all: the configuration
fixes it and nobody types it, so naming it would be naming something that
cannot be set.

**Applying it is a chain and not an assignment**, which is why this took more
than the prim viewer's version. The enumerations arrive, then the supercells of
one, then a window of its configurations, and only that last answer can say
where a name sits in the listing. So the request is parked in a ref and the two
effects that already read `?supercell_name=` and `?configuration_id=` consult it
first — it is the same question, asked by a press instead of by a URL. A token
that goes up alongside it makes the chain re-run even when the state names the
enumeration already open, which would otherwise set nothing those effects watch.

**What is refused, and what is merely reported.** A text that is not JSON, a
choice that is not one of the choices, a matrix that is not three rows of three
whole numbers, a name that will not split — all refused whole, and nothing is
applied. A supercell the enumeration does not have, or a configuration not in
the window that arrived, is *reported*: the settings around it were applied and
saying otherwise would be false. Both cases say which name they could not find.

There is no `symmetry` group and no `applied`, because neither is built here.
When they arrive they take the names the prim viewer already gives them.

### Choosing a configuration lives above the drawing, not in the rail

The rail holds settings — things about how the view draws. Which configuration
is on screen is not a setting; it is what the view is *of*. It sits in a row
under the bar: the supercell (for a set), the page, the configuration, and the
stepper beside them.

**The enumeration and the source are not among them.** They answer a different
question — *what* is being looked at, rather than *which one of it* — and they
are chosen once and then left alone, where the controls beside the drawing are
worked constantly. So they sit in the app bar with the project select, which is
the same kind of thing, and which is where this app's own Bokeh enumerations
page already puts them.

The alternatives were a second row of controls, which costs the view height
permanently and splits Supercell/Page/Configuration apart; smaller type, which
shrinks the most-used controls to make room for the least; and a rail section,
which the rail's own rule forbids — the rail holds settings, and which
enumeration is on screen is no more a setting than which configuration is.

The cost is real and worth stating: the app bar is edge-revealed chrome, so
those two are tucked away until the pointer is brought to the top of the window.
That is the right trade for a control set once a session, and the wrong one for
a control pressed every few seconds — which is exactly the line the split
follows.

The select is labelled **Source**: it picks which of the enumeration's
collections the view reads, and the collections name themselves in its options.

The same argument that put `PERSP | ORTHO` in the bar puts the stepper there:
it is pressed repeatedly while watching the drawing.

### A list is a sequence; only a set is grouped by supercell

The two collections are not two views of one thing and must not be read the
same way.

A **ConfigurationSet** is unique, canonical, and naturally indexed by supercell
— so it is read supercell by supercell, and the supercell select comes first.

A **configuration list** is an ordered sequence. The same configuration can
appear in it several times, symmetrically equivalent and in different
supercells, and *the order it was written in is the whole of what relates
them*. Grouping it by supercell would scatter the very rows a reader is
comparing. So a list is asked for flat, keeps its order, and each row names the
cell it happens to be in; there is no supercell select at all, and the cell is
read off the configuration's name above the drawing.

Reading a list as though it were a set is what the first version did, and it
looked like nothing being wrong — the same interface, the same controls, silently
reordered contents.

### The occupation and the block are shown together or not at all

They arrive separately — the occupation comes with the configuration, the block
comes from a request — and pairing a new one with an old one does not look like
a delay. It looks like a different crystal.

Stepping through a list, where each configuration can be in a different cell,
it showed as atoms recolouring inside an outline that had not moved: the new
configuration's occupants read onto the old cell's sites, which is a picture of
nothing that exists. Only the *sites already drawn* changed colour, and the cell
lines and the site count caught up whenever the clicking stopped.

So the view is only ever handed a matched pair, checked against the matrix the
supercell response echoes back. A step still loading holds the last whole
picture rather than assembling half of the next one.

### What waits is the value typed, not the request

The block was fetched behind a 250 ms debounce. That debounce exists for one
reason — typing `12` into the repetition passes through `1`, and the block that
names is not worth drawing — but it was sitting on the *request*, so it delayed
every other reason the block changes, and the loudest of those is stepping from
one configuration to the next.

The wait belongs on the repetition value instead. Everything *chosen* — a
configuration, a supercell, a source — is a complete choice the moment it is
made and is drawn at once; only what is *typed* settles first. The supercell
route is cached server-side by its matrix, so stepping back and forth through a
listing asks the server once per cell and never again.

One consequence worth naming: the Summary block reads the settled repetition,
because it describes what is drawn, while the Repetition section header reads
the live one, because it describes what is set.

### Long listings are paged, not scrolled

A supercell can hold four thousand configurations and a list any number, and a
select with four thousand entries is not a control. The Bokeh view solves this
with a **page select** beside the **configuration select** — `Pg. 1: (0-99)`
picks the hundred, the second picks one of them — and that is copied here, for
both collections rather than only for the list.

Two sizes, and they are independent:

| | | |
|---|---|---|
| `PAGE_SIZE` | 100 | what a select holds; cut out of what the browser already has, so turning a page asks nothing |
| `WINDOW_SIZE` | 5000 | what one request brings; fifty pages, which is every enumeration here in a single fetch |

The position tracked is the position in the *whole* listing, not in the window —
a position steps, and which window it falls in is a consequence. The window
moves only when a position lands outside it, which paging within one never does.

### Configurations arrive one supercell at a time

Measured against MgCd_o, whose largest enumeration holds 98,415 configurations
in 91 supercells:

| | supercell listing | worst single supercell, occupations included | flat index of everything |
|---|---|---|---|
| size | 10 KB | 473 KB (4,200 configurations) | 2.5 MB names / 10.9 MB with occupations |

So the split is by supercell. The consequence that matters is not the size but
what it buys: **with one supercell's configurations in hand, stepping to the
next costs no request at all.** The Bokeh view does a websocket round trip per
press; this does none. Crossing a supercell boundary costs one.

That an enumeration's largest supercell is small is a fact about the
enumerations people write and not a guarantee, so the route pages (`offset`,
`limit`, and a `total` that says when paging is happening). Nothing in MgCd_o
reaches it.

### The viewer never re-frames the camera

`RESET VIEW` in the bar is the only thing that moves it, exactly as in the prim
viewer. Not a change of configuration, not a change of supercell, not a change
of repetition.

Keeping the orientation *is* the feature. A configuration list can hold the
same configuration several times over — symmetrically equivalent, sitting in
different supercells, in whatever order it was written — and telling those apart
means seeing them from one direction. A camera that re-aimed itself whenever the
cell changed would throw away precisely the context that makes the comparison
possible, and it would do so most often exactly where the comparison is hardest.

This was got wrong first: the camera re-framed on every change of cell, on the
argument that a new box may leave the viewer inside it. That does happen, and it
is what the one press is for. The cost of the automatic version is silent and
constant; the cost of the manual one is a button.

### Turning the view is the prim viewer's row, over this viewer's three cells

*Built on 2026-08-22.*

Nothing re-aims the camera here but the reader, so the reader needs a way to aim
it by a known amount. That is `RotationControl`, rendered rather than forked:
the same row the prim viewer grew, in the same place — a row of its own beneath
the drawing — with the same three sections and the same reasoning behind each.
It is recorded in full under "Rotating the view, always reachable" in
`Prim_viewer_design.md`, and that account is the one to read; what follows is
only what is different here.

**The three lattices are this viewer's own**, and they are the three the hover
readout already gives a site's coordinate in and the Projection axes section
already reads directions against:

| Basis | Here |
|-------|------|
| `a, b, c` | the prim's lattice vectors, from the geometry |
| `a', b', c'` | **the configuration's own cell** — `U = P T_config`, the unit cell of the Summary chain |
| `A, B, C` | the superlattice of the block on screen, the configuration's cell repeated |

`a', b', c'` is the one that reads differently from the prim viewer, where the
unit cell is a supercell the reader typed. Here it is the cell the configuration
was enumerated in, which nobody types — and it is recovered by dividing the
superlattice by the repetition, so it goes away under a repetition too general
to divide back out. `A, B, C` is absent until a configuration has been drawn.
A basis whose lattice is absent cannot be chosen, and one that goes away under
the pointer takes the row back to the view's own axes; that is the control's own
rule and it is right here for the same reason it is right there.

**None of the three ever moves.** On the prim viewer the unit cell's and the
supercell's vectors turn as operations are applied to the crystal. This viewer
applies no operations, so all three are the cells as enumerated and stay put —
which makes the crystallographic bases here strictly more dependable than they
are there.

**There is no translation line for the row to sit over.** On the prim viewer the
row sits above the line reading how far the applied operations have carried the
atoms, and the point of the arrangement is that the two are separate accounts.
Here the line below is the caption saying what a site is drawn as, and the row
goes above it for a plainer reason: a control under the caption would read as a
note on the note.

**The state text gains a `rotation` group**, `{basis, angle}`, exactly the prim
viewer's — the same five bases and the same bounds, so a state copied out of one
viewer names the row in the other. It is written out field by field in
`enumViewState.ts` as every group is, rather than shared out of
`viewStateText.ts`, which carries the layout and the readers and names no
setting; what could drift in *meaning* — which bases there are, and how far an
angle may go — is single-sourced in `rotationBasis.ts` and `viewAxes.ts`, which
both readers call. `projection_axes.angle` is gone from this viewer's state as
it is from the prim's, and a text that still names one is refused rather than
quietly turned by.

### What stays on the page, and what says itself once

Three navigation controls stacked in front of one drawing means a reader can
ask for something that is not there, and the viewer has to say so without
getting in the way afterwards. The rule that settles which form a message takes
is **whether it is still true of what is on screen**:

| | Form | Why |
|---|---|---|
| the prim will not load | inline `error` Alert | nothing can be drawn; it is true until it is fixed |
| the project has no enumerations | inline `info` Alert | still true, and read off `enumIds` rather than remembered |
| the chosen collection is empty | inline `info` Alert | still true, and read off the listing |
| a listing would not load | **snackbar**, auto-hiding | a different choice fixes it, and by then the message is describing a state the page has left |
| a link named something that does not exist | **snackbar**, auto-hiding | already recovered from by the time it is read |

Both inline notes are *derived*, not stored: choosing the collection that does
exist clears the note with nobody having to dismiss anything. That is the whole
point of the split — a stored error string outlives the condition it describes,
which is exactly what an `AxiosError: Request failed with status code 422`
pinned to the top of the page was doing.

**A message never carries the transport's own words.** "Could not load the
configurations of SCEL3_1_1_3_0_0_0." says what failed and what it was about; a
status code says neither, and no reader can act on one.

**An empty collection names which one is missing.** `No configuration list
exists for enum-1.` — an enumeration is written with a `ConfigurationSet`, a
list, or both, so naming the missing one sends the reader to the other option,
where "no configurations" would send them looking for a fault.

Two guards keep that message honest, and each came from a request that failed:
a supercell may only be asked for while the listing that vouches for it is the
listing for the project, enumeration **and collection** now in force, and with
no configuration to draw the view is given no cells at all rather than falling
back to one, which would draw the prim's own default occupants under a note
saying the collection is empty.

### Highlighting gains two rules, and takes three back from the prim

The prim highlights by site attribute. A configuration can be asked two
questions a prim cannot, and they go at the top of the same select because a
reader choosing what to pick out does not care which kind it is:

| Rule | Picks out |
|---|---|
| `Occupant` | the sites holding one occupant — `Mg`, `CO.x` |
| `Occupant (chemical name)` | the sites holding one species, over the occupants that share it |
| `Equivalent sites` | one asymmetric unit of the **configuration** — `s1`, `s2` |
| `Site symmetry (International)` / `(Schoenflies)` | the sites whose group under the **configuration** is that one |
| *(six of the prim's site attributes)* | unchanged |

Stepping with a highlight on is the view's best trick: the rings follow the
occupation and the tinted chip counts them, while nothing else moves.

**Three of the prim's nine attributes are not offered here at all.**
`site_name` and the two site point groups are the prim's answers, and a
configuration breaks symmetry the prim has: two sites the prim calls equivalent
are generally not equivalent once occupants sit on them, and a site's own group
is generally smaller. Offering them on a configuration page is offering a
correct description of a different crystal, which is the worst kind of wrong —
`m-3m` on every site of a sublattice is exactly what a reader expects to see,
so nothing about it looks like an error. They are replaced by the three above,
which name the same questions with the same labels and answer them of the
configuration. `isPrimSymmetryAttribute` is the one place that says which three.

**`default_occ` and `default_chemical_name` stay the prim's, deliberately.**
They read as prim answers because they *are* prim answers, and that is what
makes them worth having here: picking out "the sites holding the prim's default
occupant" is picking out the sites that have *not* flipped. A configuration
page asking a question about the prim is not a leak; it is the comparison.

### The per-site answers cannot go in the draw table

The draw table is keyed by the triple (sublattice, allowed occupant, atom),
which is what makes a block of a hundred thousand atoms drawable: the per-atom
loops do one array index and no lookups. Every rule above but the last three is
settled by that key, so one entry answers for every cell.

The configuration's own symmetry is not. **Two sites sharing a sublattice and
an occupant can be in different orbits with different site symmetry** — that is
the whole content of the route — so no entry keyed by the triple can carry the
answer. MgCd_o's `SCEL3_1_1_3_0_0_0/0` is the smallest case here: three Mg on
one sublattice, one of them alone in `s1` with `-6m2` and the other two in `s2`
with `3m`.

So the picking is done **per site**, in one pass over the configuration, into a
byte per site; and the table holds each triple twice, once highlighted and once
not, for the expansion to choose between. Twice a handful is still a handful —
eight entries for a two-sublattice binary — and the per-atom loops are
untouched.

That pass is also the pass that counts. The rings on screen and the number on
the chip are two readings of one question and a reader compares them directly;
computing them apart is how they come to disagree.

### The symmetry is a third answer, and is checked like the other two

It arrives on its own, from its own request, and everything the matched-pair
rule says about the occupation and the block says here too — with one sharper
point: **a matrix does not name a configuration.** Every configuration of one
supercell shares its `T`, so the check the drawing makes would pass for the
configuration next door. The route echoes the project, the enumeration, the
collection, the supercell name, the configuration id *and* the matrix, and
`symmetryAnswers` requires all six. The ordinary step — next configuration,
same cell — is exactly where a matrix-only check would let a stale answer
through, and what it would look like is rings around sites that have no such
symmetry, and a hover card naming an orbit the site is not in. Neither says
anything is wrong.

**The drawing waits for the symmetry only when the highlight is one the
symmetry alone can answer.** The symmetry costs a request per configuration
where the occupation costs none, and is wanted less often than it is fetched,
so making every step wait for it would slow the common case for nothing. But
with `Site symmetry` chosen, drawing the new configuration before its orbits
are known blanks every ring — and blank rings read as *no site has this
symmetry*, not as *not yet*. A refusal counts as an answer: what is waited for
is a reply, not a particular one.

Where the symmetry is not in hand, nothing is claimed. The rules pick out
nothing and the hover card leaves its symmetry line off entirely — not a dash,
which reads as an answer, and never the prim's, which is the claim being
replaced. `siteSymmetry` is handed to the view whenever a configuration is
drawn, in hand or not, precisely so that the view's own fallback to the prim
cannot happen.

### The symmetry is the supercell's, and a non-primitive cell is flagged

The operations reported are those of the **supercell's** factor group that
leave the configuration invariant — exactly the operations a drawing of that
supercell can show, and so exactly the ones the Symmetry section will be able
to apply.

That makes the answer depend on the cell the configuration was written in: the
same ordering in a redundant supercell reports lower symmetry, because the
operations relating the copies are not operations of the smaller cell's own
factor group. Reducing to the primitive instead was considered and rejected —
it answers about a crystal that is not the one on screen, and the viewer would
then be naming orbits of a cell it is not drawing.

So the answer stands as it is and `is_primitive` is surfaced instead, as a
derived note in the Highlighting section: *not primitive: the ordering repeats
within this cell, so the symmetry here is lower than the ordering's own.* The
Highlighting section is where it sits because that is where a reader asks the
question it qualifies; the Summary block is where it will belong once the
symmetry rows there are wired, and it should move then rather than be copied.

### A refused symmetry is said twice, in the two forms the rules give

The route will not answer above 1000 sites, which for a large cell is its
ordinary answer and not a fault: the drawing is unaffected and only the
symmetry is missing. Both message forms apply, and each carries its own half:

- a **snackbar**, once — `Could not get the symmetry of SCEL8_1_4_2_1_0_0/12.`
  Worth hearing without opening a section, and gone by the next step.
- a **derived note** in the Highlighting section, for as long as that
  configuration is on screen — naming the site count, which is the fact a
  reader can act on, and saying what is consequently missing. Derived and not
  remembered, so stepping away clears it with nobody dismissing anything.

The site count is stated as a fact and not as a cause. The browser does not
hold the server's bound and must not: duplicating it would refuse
configurations the server would happily answer for the moment the bound moved.

### Vacancies are drawn, and can be hidden

A vacancy is an occupant like any other and is drawn as one, which is what the
Bokeh view does (`excluded_species=[]`). But a vacancy is also a site with
nothing on it, and a lattice full of drawn vacancies hides the ordering being
looked at — so the **Occupants** section carries a switch. Hidden, the site
draws no marker at all and the count above the drawing falls by as many.

This is the one rail section the prim viewer has no counterpart for. It exists
because the prim draws every site as its first allowed occupant, and nothing
about that is a choice.

### A molecular occupant is drawn as its atoms

One marker per site draws an atomic occupant correctly and a molecular one
wrongly: a CO on a site is two atoms half an Ångström either side of it, not one
sphere at it. So a site draws one marker per atom of whatever occupies it, and
an atomic occupant is the case of one atom at no offset — the expansion is the
identity for every prim with no molecules in it and needs no special case
anywhere.

The atom offsets come from the **prim's own JSON**, which the browser already
holds as `ProjectData.prim_str`; no route serves them and none needs to. An
occupant absent from the prim's `species` block is one atom of its own name.

A marker is no longer a site, which has two consequences worth stating:

- **A site is counted once however many markers it drew.** One CO is one site.
  `countDrawnSites` counts markers with `atomIndex === 0`.
- The atom offset is applied **before** any symmetry operation, so a molecule
  turns with the crystal — and the drawing then agrees with the occupant the
  operation lands on, a `CO.x` carried by a 4-fold being drawn exactly where
  `CO.y` sits.

**Open — atom colours.** `PrimResponse.species` is keyed by the *occupants'*
chemical names, so a prim whose only occupant is `CO` has draw parameters for
`CO` and none for `C` or `O`. An atom with no entry of its own is drawn as a
shade of the occupant it belongs to, which is the convention `makeOccupantColors`
already uses for occupants sharing a species. It keeps a molecular prim legible;
it does not make C grey and O red. Serving per-atom draw parameters would, and
is a field on an existing route rather than a new one.

**Untested against real data.** No enumeration exists in any registered project
for a prim with vacancies or with molecular occupants — only MgCd_o and
SiGe_occ have enumerations, and both are simple binaries. Both paths are covered
by fixed cases in `configurationDrawing.test.ts` and neither has been seen on
screen.

### The legend keys markers, so it is atom-level here

The prim viewer's rule — list what is drawn, not what the prim allows — is the
whole of the legend on that page, where a site is one marker of its default
occupant. Here it is not enough, and the reason is the section above: a
molecular occupant is *not* a marker. What is on screen is a C and an O half an
Ångström either side of the site, and a legend that showed one dot beside
`CO.x` would be naming something nobody can point at.

So a row is a marker. A molecular occupant takes one row per atom drawn, named
for the atom with the occupant after it — `C — CO.x` — and repeated atoms are
one row, an `O2` being one marker drawn twice. An atomic occupant is one row of
its own name, which is every row on a binary and is why the common case reads
as `Mg` / `Cd`.

Two things this settles that only a configuration could raise:

- **A hidden vacancy is not a row.** `showVacancies` off leaves the site with
  no marker at all, and the drawn set is asked of the spheres an occupant
  builds rather than of the occupant, so whatever stops it drawing stops its
  row too.
- **The order is the prim's, not the occupation's.** Walking the occupation
  gives the order the occupants were first met in, which changes from one
  configuration to the next — stepping a list would shuffle the rows under the
  reader for no reason but which site came first.

`ConfigurationDrawing.drawnOccupants` was written for this and was occupant
names alone. It is now `legend`, built in the same pass and expanded through
`drawnOccupants.ts`: two answers to "what is drawn", one of them a name and one
a marker, is the drift a second list invites.


## What was got wrong, and what it looked like

Kept because both mistakes were invisible as errors and visible only as a
drawing that was quietly wrong — which is the kind this viewer is most exposed
to, and the reason `configurationDrawing.ts` is a module that can be tested
without three.js.

**The superlattice vectors are the columns of `T`, not its rows.** The payload
writes the matrix out row by row, and `S = P T` with `P` the prim lattice
*column* vector matrix, so a lattice point is `u = T n` and carrying it back
inside the cell is `u - T floor(T^-1 u)`. Using the rows agrees for every
diagonal matrix — a 2×1×1 and a 2×2×2 both come out right — and fails only on a
sheared cell. What it looked like: MgCd_o's `SCEL4_1_2_2_0_0_0` drew six sites
of its eight, the two whose per-site lattice points fall outside the cell simply
not appearing, and one of the two Cd atoms in the drawing was missing. The chip
read `6 sites` and nothing said why.

**There were two site orderings, and the payload's docstring said they were
one.** CASM's linear site index is sublattice-major, `b * n_unitcells + c` —
what `libcasm.configuration.Configuration.occupation` is ordered by, and what
the route serves unrearranged. `/prim/supercell/` used to list the *drawn*
sites by repeating each lattice point over the basis, `c * n_basis + b`, and
the drawing read the occupation that way. The two coincide when the prim has
one sublattice or the cell has one unit cell, which is every case in the unit
tests — and the tests asserted cell-major in their own comments, so the suite
checked the code against itself. What it looked like: nothing. The mistake is a
permutation of the sites, so the composition is exactly right and the picture
is a plausible ordering of the right formula; it is simply not the
configuration that was asked for. Both MgCd_o and SiGe_occ are two-sublattice,
so every configuration drawn at volume ≥ 2 was wrong this way.

The lesson the other two teach, sharpened: a fixed case written from the same
understanding as the code is not a check.
`tools/occupation_index_reference.py` drives
`libcasm.configuration.Supercell`'s own converters, and
`configurationDrawing.reference.test.ts` holds the browser to those.

**A repetition is not indexed by the block.** The occupation belongs to the
configuration's cell; the block is that cell repeated. Reading the occupation by
the site's position in the *block* runs off the end of it as soon as the
repetition is more than one, and every site past the first copy draws nothing.
What it looked like: the atoms filled one corner of an outline eight times their
size. Both a repeat and a periodic image are the same question — a lattice point
outside the configuration's cell that has to be carried back into it — and
answering it that way covers both with one piece of arithmetic.


## Still to do

- **Symmetry operations.** The prim viewer's Symmetry section has no counterpart
  here yet, and it is the largest remaining gap. It should be richer for a
  configuration than for a prim: an operation permutes the occupation as well as
  moving the atoms, so the subgroup leaving the *configuration* invariant is its
  own factor group — which the symmetry route now counts
  (`n_factor_group_operations`) but does not list. Listing the operations is
  either a field on that route or browser-side work from the `site_rep`
  matrices `/prim/supercell/equivalents/` already returns. Whether the operation
  lands on a configuration that is *in* the enumeration is worth saying too.
- **The Summary block's symmetry rows are silent.** `/prim/symmetry/` and
  `/prim/supercell/symmetry/` are not called here yet, so the block falls back
  to saying nothing, which is what it does on the prim page before those routes
  answer. Wiring them up is the same code. A configuration wants one row those
  two cannot give — its own factor group order, which is in hand — and that row
  is where the `is_primitive` note should end up, rather than in Highlighting
  where it sits now.
- **A pasted configuration is looked for in the window held.** `PASTE` finds a
  configuration by name in the window of the listing that arrives, which is the
  same limit `?configuration_id=` has always had; a configuration further down
  a long listing is not found. Unlike the deep link it says so rather than
  leaving the view where it was without a word, but saying so is not finding
  it. What would fix it is the route answering where a name sits in its own
  listing, which nothing asks for yet.
- **Deep links apply on load only.** `?enum_id=`, `?supercell_name=` and
  `?configuration_id=` work on a fresh mount and are not watched afterwards, so
  editing them in the address bar of a page already showing this route does
  nothing. Nothing writes them back either, so the address bar does not follow
  the selection and a configuration on screen cannot be copied out of it.
- **The legend's lattice vector rows.** The occupant rows are built; the rows
  naming the drawn lattice vectors are not, and they wait on what decides that
  two of a set are equivalent — see the legend decision in
  `Prim_viewer_design.md`. `OccupantLegend.tsx` is a column and takes them
  under a hairline without moving what is above.
