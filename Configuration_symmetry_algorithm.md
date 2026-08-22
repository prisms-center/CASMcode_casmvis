# Configuration symmetry — what it costs, and what is left

Notes from making `…/enum/{id}/configuration/symmetry/` fast enough to answer
while a reader steps through a listing. Two of the three problems turned out to
be ours; the third is a real algorithm and is not solved here.

Measured throughout on a cubic binary prim, one sublattice, `n × n × n` cells,
in two regimes — **ordered** (all one occupant, the whole supercell factor group
leaves it invariant) and **disordered** (random, almost nothing does). Those
bracket the range: an enumeration holds both, and the pure end members appear
in every supercell.


## Where it started

220 seconds for a 512-site disordered configuration, and cubic in the cell.


## Problem 1 — asking libcasm three times for one thing

The obvious shape asks for each piece separately: `asymmetric_unit_indices` for
the orbits, then `make_invariant_subgroup(configuration, site_indices={l})` per
site. Each of those searches the whole supercell factor group again, and the
per-site one does it `n_sites` times. That is the cube.

All three want the same object. **Compute the configuration's factor group
once; derive the rest from the operations' site permutations.**

| | |
|---|---|
| orbit of a site | the sites the group's operations carry it to |
| site symmetry group | the operations whose permutation fixes it |

Two things make the derivation cheap, and both are easy to get wrong:

- `make_invariant_subgroup` returns **every element**, not a generating set, so
  an orbit needs no closure — applying each element once to a site already
  reaches everything. Writing it as a closure instead walks every
  (site, operation) pair, which for an *ordered* configuration is the whole
  group times the whole cell: 48 million pairs at 1000 sites, and slower than
  the disordered case it was written to rescue. That mistake was made and
  measured — 7.8 s, against 2.0 s for the direct version.
- Only one entry of each permutation is ever needed, so `permute_index(site)`
  serves and the full permutation arrays are never built.

Orbit–stabilizer bounds the work at `n_orbits × |factor group|`, which summed
over orbits is `Σ |orbit| × |site group|` — at most 48 sites' worth per site.

Verified against libcasm on 5,178 site groups across every configuration of
several cells, and per site rather than per orbit, so it does not depend on
orbit ordering.


## Problem 2 — a default that is wrong for this use

After problem 1 the whole cost was one call to `make_invariant_subgroup`, and it
was still quadratic. The invariance test breaks at the first site that does not
match, so a disordered configuration should be rejected almost instantly. It
was not.

`SupercellSymOp::permute_index` is `fg_perm[trans_perm[i]]`, and
`translation_permute()` is an O(1) lookup **only when the supercell stored its
translation permutations**:

```cpp
if (superlattice.size() <= max_n_translation_permutations) {   // default 100
  translation_permutations = make_translation_permutations(...);
}
```

Above 100 unit cells it is not stored, and `permute_index` rebuilds a whole
permutation per call — so a test that exits on its first site still pays a pass
over the cell, on every one of `48 · n_unitcells` operations. That is the
quadratic, and it is why the cost jumped between a 64-site cell and a 125-site
one rather than growing smoothly.

Constructing the supercell with `max_n_translation_permutations` raised:

| 1728 sites | default | table stored |
|---|---|---|
| disordered | 5927 ms | **1.8 ms** |
| ordered | 5484 ms | **453 ms** |

The cost is `n_unitcells × n_sites` indices — 24 MB at 1728 sites — which is
why `MAX_SYMMETRY_SITES` bounds it too. The default is right for code that
builds many supercells and asks each of them little; it is wrong for a viewer
that holds one and asks it repeatedly.

**Worth raising with libcasm.** A 3000× difference on a common operation, from
a default, is the kind of thing callers will not find.


## Where it stands

Route, end to end, including classification and the primitivity check:

| sites | ordered | disordered |
|---|---|---|
| 512 | 47 ms | 12 ms |
| 1000 | 158 ms | 42 ms |

`MAX_SYMMETRY_SITES = 1000`. The binding constraints are now the ordered case
and the permutation table's memory, not the disordered case that started this.


## Problem 3 — the ordered case, unsolved

Early exit cannot help an ordered configuration: every operation *does* leave it
invariant, so every test runs to the end of the cell. `48 · n_unitcells`
operations × `n_sites` is irreducibly quadratic **if every operation must be
tested**.

It need not be. `Stab(C)` is a subgroup, so for `s ∈ Stab`:

> `g ∉ Stab` ⟹ `s·g ∉ Stab`, since otherwise `g = s⁻¹(s·g) ∈ Stab`.

So one test decides a whole coset. Take `S_T = Stab ∩ T`, the pure translations
leaving `C` invariant — `|S_T|` is exactly the redundancy, how many times the
primitive configuration repeats, and `make_primitive_configuration` gives it
cheaply. Left cosets are the cheap ones to walk: `(1,u)·(f,t) = (f, t+u)`, so a
coset is found by adding `S_T`'s unit cells to an operation's own, with no group
multiplication at all.

Tests drop from `|G|` to `|G|/|S_T|`. Measured, before problem 2 was found, on a
1000-site ordered cell: **48 tests instead of 48,000, 108 ms against 1972 ms**,
and verified to give exactly `Stab(C)` on 1,072 configurations.

It collapses precisely the configurations a supercell holds most of, and does
nothing for a primitive one — where `|S_T| = 1`. But a primitive configuration
is disordered enough for early exit to work, so the two cover each other.

### Why not compute on the primitive and tile the answer back?

Because it answers a different question — the one this viewer decided against.

| | primitive? | own cell | via primitive |
|---|---|---|---|
| all A in 2×1×1 | no | `4/mmm` | `m-3m` |
| all A in 4×1×1 | no | `4/mmm` | `m-3m` |
| all A in 2×2×2 | no | `m-3m` | `m-3m` |
| ABAB in 4×1×1 | no | `4/mmm` | `4/mmm` |

What is served is `Stab_G(C) = SpaceGroup(infinite crystal) ∩ G`, and `G` — the
supercell factor group — depends on the **shape** of the cell, not on how
redundant it is. That is what the 2×2×2 row shows: it is redundant, but still
cubic, so `G` keeps all 48 operations and tiling happens to agree. 2×1×1 is
tetragonal, `G` drops to 16, and the answers part.

There is a second reason they cannot coincide in general, particular to the
supercell reading: an operation "fixes" a site when it maps it there *modulo the
supercell*. Inversion about the origin sends the site at (1,0,0) to (−1,0,0),
which is that site again modulo a 2×1×1 cell — so it belongs to that site's
group here, and does not fix the corresponding point of the infinite crystal at
all.

**The performance half of the idea does work**, and is worth keeping separate
from the correctness one. Holding the supercell-restricted answer fixed:

> `g ∈ Stab_G(C)` iff `g ∈ G`, `g` preserves `S_p`, and `g` restricted to `S_p`
> leaves `C_p` invariant.

The middle condition is free — an operation of the infinite crystal's space
group must preserve its translation lattice, so any `g` that does not is
excluded at once. The third runs against the **primitive** configuration, at
`O(n_sites_p)` rather than `O(n_sites)`.

That is the exact dual of the coset rule: pruning does `|G|/r` tests costing
`O(n_sites)` each, this does `|G|` tests costing `O(n_sites/r)` each. Same
total, same lever — the redundancy `r` — and either would do.

### CASM has already treated this, in `copy_configuration`

`unique_generating_prim_factor_group_indices`
(`src/casm/configuration/copy_configuration.cc:468`) works with exactly the
three groups at issue, and its comment names the structure:

```
// keep only one of the set generated by:
//     supercell_fg_op * prim_fg_op * prim_motif_supercell_fg_op
```

That is a **double coset** decomposition, `supercell_fg \ prim_fg /
prim_motif_supercell_fg` — the target supercell's factor group on one side, the
*primitive motif's* supercell factor group on the other. `canonical_form.hh`
states the consequence that makes it necessary: operations of the supercell
factor group do not generate all the equivalents of a non-primitive
configuration, because the operations relating them are not in that group.

The same relationship gives `Stab_G(C)` as a **construction** rather than a
search, and it is verified — 820 configurations of four cells and two prims,
operation for operation, no mismatches:

> `Stab_G(C) = { (f, u+v) : (f,u) ∈ Stab_{G_p}(C_p), v ∈ S_T, (f,u+v) ∈ G }`

with `S_T` the pure translations of `S` leaving `C` invariant. The expensive
search runs on the **primitive** cell — `|G_p|` tests over `n_sites_p` sites —
and the lift is `|Stab_p| × |S_T|` table lookups.

Note this is *not* tiling the site symmetries back, which gives the wrong answer
(above). The stabilizer lifts; the site symmetry is then derived in the big cell
from the lifted group, where "fixes a site" means fixing it modulo `S`.

Getting `S_T` wrong is the trap. Deriving it from `T_p⁻¹ T` assumes a diagonal
relationship that `make_primitive_configuration` does not guarantee, and that
mistake under-counted 108 of 820 cases — always producing a subgroup, never a
wrong group, which is exactly the kind of error that survives a light test.
Taking `S_T` as the translations that leave `C` invariant needs no such
assumption.

### What would still be missing

For a configuration that is primitive *and* highly symmetric, neither lever
applies. The remaining idea, not implemented or proven:

For each point operation `f`, compute `C_f = f·C` in one pass, then ask whether
`C_f` is a translate of `C` rather than searching all translations for one.
Fingerprint each site by its occupant and a fixed neighbour shell, take the
rarest fingerprint class, and let the candidates be the translations carrying a
member of that class onto a reference site — then **verify each candidate
exactly**.

The correctness obligation is one line: a pure translation carries a site's
whole neighbourhood rigidly, so the fingerprint is translation-invariant, so the
candidate set provably contains every true translation. Verification is exact,
and the fingerprint's quality affects only speed. That is the discipline any
version of this has to keep — correctness resting on a proven *necessary*
condition, never on a filter being tight.

The subproblem is d-dimensional cyclic matching on a torus; Booth's
least-rotation algorithm (1980) is the 1D canonical-form case. More broadly this
is colored-graph automorphism restricted to a known group, where the standard
machinery is partition backtrack — Leon's algorithm, and the refinement approach
in McKay's *nauty* — treated in Seress, *Permutation Group Algorithms* (2003)
and Holt, Eick & O'Brien, *Handbook of Computational Group Theory* (2005).
CASM's own `make_canonical_configuration` solves a closely related orbit
problem and may already hold the primitives.

*These references are pointers to check, not verified claims.*


## A correction worth keeping

An early sketch of this used the rule *"if C is not invariant under B, it is not
invariant under B², B³, …"*. **That is false.** `Stab` is a subgroup, so it is
closed under powers, but membership is not inherited downward along a cyclic
subgroup: `B ∉ Stab` constrains nothing about `B²`.

The counterexample is small enough to check by eye — a 2×1×1 cell with
occupation `[A, B]`, and `B` the translation by one cell. It swaps the two
sites, so `C` is not invariant; `B²` is the identity, so it is. Only the
contrapositive is usable: if `Bⁿ ∉ Stab` for any `n`, then `B ∉ Stab`.

The coset rule above is what that idea should have been, and unlike it, it is
sound.
