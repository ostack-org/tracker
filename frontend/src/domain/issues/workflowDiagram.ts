// A workflow drawn as a diagram: where its statuses sit, the lines its
// transitions draw between them, and the edits the diagram makes. Positions
// are presentation only; they never change how work moves.
import { newTransition, type Point, type WorkflowDraft } from './workflows';

/** The box a status is drawn in. */
export const statusBox = { width: 168, height: 40 };
/** Room between boxes, leaving space for the markers drawn around them. */
const gap = { x: 96, y: 120 };

/** Whether a transition can be taken from status s. */
const leaves = (t: { from: string[]; to: string }, s: string) =>
  t.to !== s && (t.from.length === 0 || t.from.includes(s));

/** How many moves each status is from the initial one; unreachable ones come last. */
function depths(d: WorkflowDraft): Map<string, number> {
  const depth = new Map([[d.initial_status, 0]]);
  for (let frontier = [d.initial_status], n = 1; frontier.length; n++) {
    const next: string[] = [];
    for (const t of d.transitions) {
      if (depth.has(t.to) || !frontier.some((s) => leaves(t, s))) continue;
      depth.set(t.to, n);
      next.push(t.to);
    }
    frontier = next;
  }
  const last = Math.max(0, ...depth.values()) + 1;
  for (const s of d.statuses) if (!depth.has(s)) depth.set(s, last);
  return depth;
}

/**
 * Places the statuses that have no position. With nothing placed yet they
 * go in rows by how far they are from the initial status; otherwise they
 * stack to the right of what is placed, so no one's arrangement moves.
 */
export function placeStatuses(d: WorkflowDraft) {
  const unplaced = d.statuses.filter((s) => !d.layout[s]);
  if (!unplaced.length) return;
  const placed = d.statuses.filter((s) => d.layout[s]).map((s) => d.layout[s]!);
  if (placed.length) {
    const x = Math.max(...placed.map((p) => p.x)) + statusBox.width + gap.x;
    const top = Math.min(...placed.map((p) => p.y));
    unplaced.forEach((s, i) => (d.layout[s] = { x, y: top + i * (statusBox.height + gap.y) }));
    return;
  }
  const depth = depths(d);
  const rows = new Map<number, string[]>();
  for (const s of d.statuses) rows.set(depth.get(s)!, [...(rows.get(depth.get(s)!) ?? []), s]);
  for (const [row, ids] of rows) {
    const width = ids.length * statusBox.width + (ids.length - 1) * gap.x;
    ids.forEach(
      (s, i) =>
        (d.layout[s] = {
          x: Math.round(-width / 2 + i * (statusBox.width + gap.x)),
          y: row * (statusBox.height + gap.y),
        }),
    );
  }
}

/** Forgets every position and lays the workflow out afresh. */
export function relayout(d: WorkflowDraft) {
  d.layout = {};
  placeStatuses(d);
}

export function moveStatus(d: WorkflowDraft, id: string, to: Point) {
  d.layout[id] = { x: Math.round(to.x), y: Math.round(to.y) };
}

/**
 * One line of a transition from a status it starts from. Lines joining the
 * same two statuses get lanes so they don't overlap; `lane` counts from the
 * middle and is measured along the pair taken in id order, whatever the
 * line's direction.
 */
export interface DiagramLine {
  transition: number;
  from: string;
  to: string;
  lane: number;
}

/** The lines of transitions with sources; those open from any status are drawn by their target. */
export function diagramLines(d: WorkflowDraft): DiagramLine[] {
  const lines = d.transitions.flatMap((t, i) =>
    t.from.map((from) => ({ transition: i, from, to: t.to, lane: 0 })),
  );
  const pairs = new Map<string, DiagramLine[]>();
  for (const l of lines) {
    const key = [l.from, l.to].sort().join(' ');
    pairs.set(key, [...(pairs.get(key) ?? []), l]);
  }
  for (const group of pairs.values())
    group.forEach((l, i) => (l.lane = i - (group.length - 1) / 2));
  return lines;
}

/** The transitions open from every status into this one, by index. */
export const openInto = (d: WorkflowDraft, status: string) =>
  d.transitions.flatMap((t, i) => (t.to === status && t.from.length === 0 ? [i] : []));

/**
 * A name no other move out of the same statuses has, starting from `base`.
 * The server refuses two moves out of one status with the same name.
 */
export function freeName(d: WorkflowDraft, base: string, from: string[], except?: number) {
  const sources = from.length ? from : d.statuses;
  const taken = new Set(
    d.transitions
      .filter((t, i) => i !== except && sources.some((s) => leaves(t, s)))
      .map((t) => t.name.trim().toLowerCase()),
  );
  let name = base.trim() || 'Move';
  for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base.trim()} ${n}`;
  return name;
}

/**
 * Adds a transition from one status to another, named after its target, and
 * returns its index. A move that already exists is returned instead.
 */
export function connect(d: WorkflowDraft, from: string, to: string, name: string): number {
  const existing = d.transitions.findIndex((t) => t.to === to && t.from.includes(from));
  if (existing >= 0) return existing;
  d.transitions.push({ ...newTransition(to, [from]), name: freeName(d, name, [from]) });
  return d.transitions.length - 1;
}

/**
 * Takes one source off a transition. A transition left without sources is
 * removed rather than opened from everywhere; reports whether it was.
 */
export function disconnect(d: WorkflowDraft, index: number, from: string): boolean {
  const t = d.transitions[index];
  if (!t) return false;
  t.from = t.from.filter((f) => f !== from);
  if (t.from.length) return false;
  d.transitions.splice(index, 1);
  return true;
}

/** Opens a status to every other, or closes the moves that did. */
export function setOpenFromAny(d: WorkflowDraft, status: string, name: string, open: boolean) {
  if (open) {
    if (!openInto(d, status).length)
      d.transitions.push({ ...newTransition(status), name: freeName(d, name, []) });
    return;
  }
  d.transitions = d.transitions.filter((t) => !(t.to === status && t.from.length === 0));
}
