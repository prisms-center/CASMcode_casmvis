// What an enumeration's things are called, and how a name is read.
//
// Apart from `enumGeometry.ts` for the reason the prim's helpers are apart
// from `primGeometry.ts`: that module fetches, so it reaches for axios and for
// the server's address, and nothing that reaches for those can be read by a
// test. Naming a configuration and splitting a name back up is arithmetic on
// strings and wants neither.
//
// `enumGeometry.ts` re-exports all of this, so a caller that already has the
// payloads in hand need not know the two are separate.

// A configuration's full name, "SCEL4_1_2_2_0_0_0/3".
export function configurationName(
  supercell_name: string,
  configuration_id: string,
): string {
  return `${supercell_name}/${configuration_id}`;
}

// The two halves of a full name, or null if it is not one.
//
// The inverse of `configurationName`, and split at the *last* separator: a
// configuration id is a number and a supercell name has no slash in it, so
// either rule works today -- the last one goes on working if an id ever grows
// a path in it. What this is for is a name a reader typed or pasted, which is
// the form a configuration is known by everywhere it is written down.
export function configurationParts(
  name: string,
): {supercell_name: string; configuration_id: string} | null {
  const cut = name.lastIndexOf("/");
  if (cut <= 0 || cut === name.length - 1) {
    return null;
  }
  return {
    supercell_name: name.slice(0, cut),
    configuration_id: name.slice(cut + 1),
  };
}

// The volume a supercell name states, read off the name itself.
//
// "SCEL4_1_2_2_0_0_0" is four prim cells. The number is also `n_unitcells` in
// the payload; this is for the places that have a name and nothing else.
export function volumeFromSupercellName(name: string): number | null {
  const match = /^SCEL(\d+)_/.exec(name);
  return match === null ? null : Number(match[1]);
}
