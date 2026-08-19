# The Prim viewer

The Prim viewer allows users to visually inspect a CASM Prim, supercells, and allowed symmetry operations.

The documentation provides definitions of the quantities used to draw the sites and the cell lines, and the equations that update them as symmetry operations are applied.

It also provides definitions of data displayed in the Prim viewer.

## Lattices

$\mathbf{P}$ — the primitive cell lattice vectors, as the columns of a $3 \times 3$ matrix.
Set by the prim, and never changed.

$\mathbf{T}^{unit}$ — the $3 \times 3$ integer matrix in the "Supercell" settings. This value is set by the user and updated when symmetry operations are applied.

$\mathbf{U} = \mathbf{P}\mathbf{T}^{unit}$ — the "unit cell" lattice vectors, as the columns of a $3 \times 3$ matrix. Defines a set of sites that are then tiled to determine the final set of displayed sites.

$m$ — the scalar "Mult." value in the "Supercell" settings. This value is only set by the user.

$\mathbf{T}^{scel} = \mathbf{T}^{unit}m$ — the $3 \times 3$ integer matrix that defines the displayed supercell.

$\mathbf{S} = \mathbf{P}\mathbf{T}^{scel}$ — the "supercell" lattice vectors, as the columns of a $3 \times 3$ matrix. Defines the final set of sites that are displayed.

A Cartesian coordinate $\mathbf{x}$ and a fractional coordinate $\mathbf{x}_{frac}$ referenced to lattice $\mathbf{L}$ are related by $\mathbf{x} = \mathbf{L}\mathbf{x}_{frac}$, where $\mathbf{L}$ could be $\mathbf{P}$, $\mathbf{U}$, or $\mathbf{S}$.

## The prim basis

$n_{basis}$ — the number of basis sites.

$\mathbf{r}_b$ — the fractional coordinate of basis site $b$ relative to the primitive cell origin, with $0 \le (\mathbf{r}_b)_i < 1$ being the typical, expected, but not required case. 

## Integral site coordinates

CASM labels sites in a crystal using integral site coordinates `(b, i, j, k)`, where `b` is a sublattice index, and `(i, j, k)` are unit cell indices.
Unless specifically noted, the integral site coordinates are referenced to the primitive cell lattice vectors. 
Then the Cartesian coordinate of a site is $x = \mathbf{P} \cdot [i, j, k]^{\top} + r_b$.

## Initial site positions

$N = |\det \mathbf{T}^{scel}|$ — the number of primitive cells in the supercell.

$\mathbf{l}_c \in \mathbb{Z}^3$, for $c = 1 \ldots N$ — the unit cell indices of those primitive cells, as CASM gives them: the primitive cells whose origin lies inside the parallelepiped of $\mathbf{S}$.

The initial position of basis site $b$ of primitive cell $c$ is

$$\mathbf{x}^{(0)}_{c,b} = \mathbf{P}\left(\mathbf{l}_{c,b} + \mathbf{r}_b\right)$$

where $\mathbf{l}_{c,b}$ depends on the "Cell lines" setting according to the following rules:

- For "Primitive cells", the origin of each primitive cell in the supercell is chosen to be within the parallelepiped of $\mathbf{S}$, and all sites in the primitive cell are given the same unit cell indices, so $\mathbf{l}_{c,b} = \mathbf{l}_c$. This means that a site with a nonzero $\mathbf{r}_b$ may lie outside of the parallelepiped of $\mathbf{S}$, but all sites for which $0 \le (\mathbf{r}_b)_i < 1$ will be drawn within the primitive cell lines drawn for $N$ primitive cells of the supercell.
- For "Unit cells", "Supercell only", and "None", every site is brought inside the parallelepiped of $\mathbf{S}$, so $\mathbf{l}_{c,b} = \mathbf{l}_c - \mathbf{T}^{scel}\mathbf{p}_{c,b}$ for the integer vector $\mathbf{p}_{c,b}$ that brings it within the parallelepiped. This means that all sites will be drawn within the parallelepiped of $\mathbf{S}$ but there may be sites drawn within more than $N$ primitive cells.

## Initial cell line positions

Each cell line connects two endpoints, $\mathbf{y}_1$ and $\mathbf{y}_2$.
Every endpoint is initially a primitive lattice point,

$$\mathbf{y}^{(0)} = \mathbf{P}\mathbf{n}, \qquad \mathbf{n} \in \mathbb{Z}^3$$

and which points are used depends on the "Cell lines" setting.
With "Primitive cells", $\mathbf{n} = \mathbf{l}_c + \mathbf{e}$, taken over the corners $\mathbf{e} \in \{0,1\}^3$ of each of the $N$ primitive cells.
With "Unit cells", $\mathbf{n} = \mathbf{T}^{unit}(\mathbf{j} + \mathbf{e})$, taken over the corners of the $m^3$ unit cells at $\mathbf{j} \in \{0, \ldots, m-1\}^3$.
With "Supercell only", $\mathbf{n} = \mathbf{T}^{scel}\mathbf{e}$, the eight corners of the supercell.

## Centering

$\mathbf{c}$ — the translation that moves the whole drawing when "Cartesian origin" is set.

$$\mathbf{c}^{(0)} = -\mathbf{P}\left\lfloor \tfrac{1}{2}\mathbf{T}^{scel}\mathbf{1} \right\rfloor, \qquad \mathbf{1} = (1,1,1)^{\top}$$

with "At the cell center", and $\mathbf{c}^{(0)} = \mathbf{0}$ with "At a cell corner".
The floor is taken component by component, so $\mathbf{c}^{(0)}$ is a whole number of primitive cells and the middle of the supercell lands within half a primitive cell of the Cartesian origin.

## Symmetry operations

A symmetry operation is a pair $(\mathbf{R}, \mathbf{\tau})$ acting on a Cartesian coordinate as $\mathbf{x} \rightarrow \mathbf{R}\mathbf{x} + \mathbf{\tau}$.
Every operation offered belongs to the factor group of the prim, so $\mathbf{P}^{-1}\mathbf{R}\mathbf{P}$ is an integer matrix and $\mathbf{R}$ carries primitive lattice points onto primitive lattice points.

After $k$ operations $(\mathbf{R}_1, \mathbf{\tau}_1), \ldots, (\mathbf{R}_k, \mathbf{\tau}_k)$ have been applied in that order, a running rotation $\mathbf{R}^{(k)}$, a running translation $\mathbf{\tau}^{(k)}$, and a running centering $\mathbf{c}^{(k)}$ are accumulated:

$$\mathbf{R}^{(0)} = \mathbf{I}, \qquad \mathbf{\tau}^{(0)} = \mathbf{0}$$

$$\mathbf{R}^{(k)} = \mathbf{R}_k\mathbf{R}^{(k-1)}, \qquad \mathbf{\tau}^{(k)} = \mathbf{R}_k\mathbf{\tau}^{(k-1)} + \mathbf{\tau}_k, \qquad \mathbf{c}^{(k)} = \mathbf{R}_k\mathbf{c}^{(k-1)}$$

$\mathbf{R}^{(k)}$ and $\mathbf{\tau}^{(k)}$ are the rotation and the translation of the composed operation $(\mathbf{R}_k, \mathbf{\tau}_k) \circ \cdots \circ (\mathbf{R}_1, \mathbf{\tau}_1)$, which is itself an operation of the space group.
The running translation is not a sum of the $\mathbf{\tau}_k$: each operation rotates the translation accumulated so far before adding its own.
The centering is rotated and nothing is added to it, so $\mathbf{c}^{(k)} = \mathbf{R}^{(k)}\mathbf{c}^{(0)}$.

## Integral site coordinate reps

CASM's own answer to where an operation carries a site $(b, \mathbf{u})$, $\mathbf{u} = [i,j,k]^\top$, is a triple $(\mathbf{M}, \sigma, \mathbf{t})$: the integer matrix $\mathbf{M} = \mathbf{P}^{-1}\mathbf{R}\mathbf{P}$, a permutation $\sigma$ of the sublattices, and one translation $\mathbf{t}_b \in \mathbb{Z}^3$ per sublattice $b$.
The site is carried to

$$(b', \mathbf{u}') = \left(\sigma(b),\ \mathbf{M}\mathbf{u} + \mathbf{t}_b\right)$$

in integer arithmetic alone -- exact, and with no tolerance needed to say which site of the prim basis it landed on, unlike matching the Cartesian image $\mathbf{R}\mathbf{x} + \mathbf{\tau}$ back to one.

After $k$ operations, a running $(\mathbf{M}^{(k)}, \sigma^{(k)}, \mathbf{t}^{(k)})$ is accumulated the same way $\mathbf{R}^{(k)}$ and $\mathbf{\tau}^{(k)}$ are:

$$\mathbf{M}^{(0)} = \mathbf{I}, \qquad \sigma^{(0)} = \mathrm{id}$$

$$\mathbf{M}^{(k)} = \mathbf{M}_k\mathbf{M}^{(k-1)}, \qquad \sigma^{(k)} = \sigma_k \circ \sigma^{(k-1)}, \qquad \mathbf{t}^{(k)}_b = \mathbf{M}_k\,\mathbf{t}^{(k-1)}_b + \mathbf{t}_{k,\,\sigma^{(k-1)}(b)}$$

and applied to the site's own initial coordinate $\left(b, \mathbf{l}_{c,b}\right)$:

$$\left(b^{(k)}_{c}, \mathbf{u}^{(k)}_{c,b}\right) = \left(\sigma^{(k)}(b),\ \mathbf{M}^{(k)}\mathbf{l}_{c,b} + \mathbf{t}^{(k)}_{b}\right)$$

This is what `b` and `(i, j, k)` in the hover readout show, and it agrees with $\mathbf{x}^{(k)}_{c,b}$ by construction: $(\mathbf{M}, \sigma, \mathbf{t})$ is built by CASM from the same operation $(\mathbf{R}, \mathbf{\tau})$, from `libcasm.configuration.Prim.integral_site_coordinate_symgroup_rep`.

## Site positions

$$\mathbf{x}^{(k)}_{c,b} = \mathbf{R}^{(k)}\mathbf{x}^{(0)}_{c,b} + \mathbf{c}^{(k)} + \mathbf{\tau}^{(k)}$$

The running values are applied to the initial positions, not to the positions drawn in the previous step.
No site is ever wrapped or moved back inside a cell.
Because the composed operation is an operation of the space group, every drawn site is a site of the infinite crystal however many operations are applied.

## Cell line positions

Only a lattice translation moves primitive lattice points onto primitive lattice points, so the cell lines are translated by the whole primitive cells contained in $\mathbf{c}^{(k)} + \mathbf{\tau}^{(k)}$ and by no more:

$$\mathbf{n}^{(k)} = \left\lfloor \mathbf{P}^{-1}\left(\mathbf{c}^{(k)} + \mathbf{\tau}^{(k)}\right) + \epsilon \right\rfloor \in \mathbb{Z}^3, \qquad \mathbf{\Delta}^{(k)} = \mathbf{P}\mathbf{n}^{(k)}$$

$$\mathbf{y}^{(k)} = \mathbf{R}^{(k)}\mathbf{y}^{(0)} + \mathbf{\Delta}^{(k)}$$

The floor is taken component by component, and rounds down rather than to the nearest integer: half of a primitive cell is not a whole primitive cell.
$\epsilon = 10^{-6}$ allows an accumulation that has landed just below a whole cell to count as having reached it.

Since $\mathbf{y}^{(0)} = \mathbf{P}\mathbf{n}$ and $\mathbf{P}^{-1}\mathbf{R}^{(k)}\mathbf{P}$ is an integer matrix,

$$\mathbf{y}^{(k)} = \mathbf{P}\left(\mathbf{P}^{-1}\mathbf{R}^{(k)}\mathbf{P}\,\mathbf{n} + \mathbf{n}^{(k)}\right)$$

so every endpoint is a primitive lattice point at every step.

## Relative positioning of sites and cell lines

The constraint that cell lines are always drawn between primitive lattice points means that there will be a varying relative position of the cell lines and site positions when symmetry operations include fractional translations. 
The varying relative position can be calculated as the difference

$$\mathbf{\rho}^{(k)} = \left(\mathbf{c}^{(k)} + \mathbf{\tau}^{(k)}\right) - \mathbf{\Delta}^{(k)}$$

Each component of $\mathbf{P}^{-1}\mathbf{\rho}^{(k)}$ lies in $[-\epsilon, 1)$, so the varying relative position is less than one primitive cell along each lattice vector.
The lower limit is $-\epsilon$ and not $0$ because an accumulation that has landed within $\epsilon$ of a whole primitive cell is counted as having reached it.
Written in terms of $\mathbf{\rho}^{(k)}$, the site positions are

$$\mathbf{x}^{(k)}_{c,b} = \mathbf{R}^{(k)}\mathbf{x}^{(0)}_{c,b} + \mathbf{\Delta}^{(k)} + \mathbf{\rho}^{(k)}$$

The sites and the cell lines are drawn with the same rotation and the same lattice translation, and differ by $\mathbf{\rho}^{(k)}$ alone.

The centering does not contribute to $\mathbf{\rho}^{(k)}$.
$\mathbf{c}^{(0)}$ is a whole number of primitive cells and $\mathbf{P}^{-1}\mathbf{R}^{(k)}\mathbf{P}$ is an integer matrix, so $\mathbf{P}^{-1}\mathbf{c}^{(k)}$ is integral and passes through the floor unchanged:

$$\mathbf{\rho}^{(k)} = \mathbf{\tau}^{(k)} - \mathbf{P}\left\lfloor \mathbf{P}^{-1}\mathbf{\tau}^{(k)} + \epsilon \right\rfloor$$

$\mathbf{\rho}^{(k)} = \mathbf{0}$ exactly when $\mathbf{P}^{-1}\mathbf{\tau}^{(k)}$ is integral.
Each component reaches an integer independently of the others, so the cell lines can appear to "catch up" with the sites along each primitive cell lattice vector independently.

For a $2_1$ screw with $\mathbf{\tau} = \tfrac{1}{2}\mathbf{c}$ and $\mathbf{R}\mathbf{c} = \mathbf{c}$, the running translation is $\mathbf{\tau}^{(k)} = \tfrac{k}{2}\mathbf{c}$, so $\mathbf{\rho}^{(k)} = \mathbf{0}$ for even $k$ and $\mathbf{\rho}^{(k)} = \tfrac{1}{2}\mathbf{c}$ for odd $k$.
A $4_1$ screw takes four applications, and a $6_1$ screw six to return to $\mathbf{\rho}^{(k)} = \mathbf{0}$.


## Hover readout

When the pointer hovers over a site, the following data on the site is shown:

- `b=<b>, <site_name>, (i, j, k)=<(i, j, k>` — $b^{(k)}_c$ and $\mathbf{u}^{(k)}_{c,b}$: the sublattice index, a label for the asymmetric unit the site belongs to (`s1`, `s2`, ...), and the primitive unit cell indices for the site. Read from where the atom is *now*, not from the sublattice it was drawn from: an applied operation can carry a site onto a different sublattice of $\mathbf{P}$, and `b` follows it there.

- `occupants: ...` — the occupants allowed on the site, and `; DoF: ...` for its local continuous DoF, when it has any.

- `site symmetry: ...` — the site point group, international symbol then Schoenflies.

- `x_cart = (...)` — $x$, the Cartesian coordinates of the site, in the units of the Prim lattice vectors, typically Angstroms, to three decimals.

- `x_frac (prim cell)` — $\mathbf{x}^{prim}_{frac} =\mathbf{P}^{-1} x$, the fractional coordinate of the site referenced to the primitive cell lattice vectors, $\mathbf{P}$.

- `x_frac (unit cell)` — $\mathbf{x}^{unit}_{frac} =\mathbf{U}^{-1} x$, the fractional coordinate of the site referenced to the unit cell lattice vectors, $\mathbf{U}$.

- `x_frac (supercell)` — `S^-1 x_cart`. $\mathbf{x}^{unit}_{frac} =\mathbf{S}^{-1} x$, the fractional coordinate of the site referenced to the supercell lattice vectors, $\mathbf{S}$.

The fractional coordinates may be outside the range `[0, 1)`.

## Where this is implemented

- `composeRotations`, `accumulateTranslation` — $\mathbf{R}^{(k)}$ and $\mathbf{\tau}^{(k)}$, in `src/lib/cellTranslation.ts`.
- `centeringCellShift`, `centeringOffset` — $\mathbf{c}^{(0)}$, in the same file.
- `splitCellTranslation` — $\mathbf{n}^{(k)}$, $\mathbf{\Delta}^{(k)}$ and $\mathbf{\rho}^{(k)}$, in the same file.
- `makeDrawnSites` — $\mathbf{x}^{(k)}_{c,b}$, in `src/lib/drawnSites.ts`.
- `composeSiteReps`, `applySiteRep` — $(\mathbf{M}^{(k)}, \sigma^{(k)}, \mathbf{t}^{(k)})$ and $\left(b^{(k)}_{c}, \mathbf{u}^{(k)}_{c,b}\right)$, in `src/lib/siteCoordinateRep.ts`.
- `CellEdges` — $\mathbf{y}^{(k)}$, in `src/lib/PrimStructureView.tsx`.
- `make_supercell_response` — $\mathbf{l}_c$, $\mathbf{l}_{c,b}$ and $\mathbf{S}$, in `casm/vis/api/prim.py` of `CASMcode_project`.
- `make_supercell_operation_images` — $(\mathbf{M}_k, \sigma_k, \mathbf{t}_k)$, from `Prim.integral_site_coordinate_symgroup_rep`, in `python/libcasm/configuration/_supercell_orbit.py` of `CASMcode_configuration`.
