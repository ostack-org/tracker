import type { Link, LinkType } from './types';

/** Both directions of every link type, as sentences to pick from. */
export const linkPhrases = (types: LinkType[]) =>
  types.flatMap((t) => (t.outward === t.inward ? [t.outward] : [t.outward, t.inward]));

export function groupByPhrase(links: Link[]): [string, Link[]][] {
  const groups = new Map<string, Link[]>();
  for (const l of links) groups.set(l.phrase, [...(groups.get(l.phrase) ?? []), l]);
  return [...groups];
}
