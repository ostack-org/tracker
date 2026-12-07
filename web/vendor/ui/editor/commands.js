// @ts-check
// Formatting commands on Markdown text. Each takes the text and the selection
// and returns the new text and selection, so they are pure and tested alone;
// the editor applies the result to its textarea.

/** @typedef {{ text: string, start: number, end: number }} Edit */

/**
 * Wraps the selection in a marker (**, _, ~~, `), or unwraps it if the marker
 * is already around it. With nothing selected, the cursor lands between a
 * pair of markers.
 * @param {Edit} e
 * @param {string} marker
 * @returns {Edit}
 */
export function wrap({ text, start, end }, marker) {
  const n = marker.length;
  const before = text.slice(start - n, start);
  const after = text.slice(end, end + n);
  if (before === marker && after === marker)
    return {
      text: text.slice(0, start - n) + text.slice(start, end) + text.slice(end + n),
      start: start - n,
      end: end - n,
    };
  const inner = text.slice(start, end);
  if (inner.length >= 2 * n && inner.startsWith(marker) && inner.endsWith(marker))
    return {
      text: text.slice(0, start) + inner.slice(n, -n) + text.slice(end),
      start,
      end: end - 2 * n,
    };
  return {
    text: text.slice(0, start) + marker + inner + marker + text.slice(end),
    start: start + n,
    end: end + n,
  };
}

/**
 * The whole lines the selection touches.
 * @param {string} text
 * @param {number} start
 * @param {number} end
 */
const lineRange = (text, start, end) => {
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const nl = text.indexOf('\n', end > start && text[end - 1] === '\n' ? end - 1 : end);
  return { from, to: nl === -1 ? text.length : nl };
};

/** Every prefix a line can start with, so one kind replaces another. */
const PREFIX = /^(\s*)(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/;

/**
 * Starts each selected line with a prefix ("## ", "- ", "1. ", "- [ ] ",
 * "> "), or removes it where every line already has it. A different prefix is
 * replaced. Numbered lists count up.
 * @param {Edit} e
 * @param {string} prefix
 * @returns {Edit}
 */
export function prefixLines({ text, start, end }, prefix) {
  const { from, to } = lineRange(text, start, end);
  const lines = text.slice(from, to).split('\n');
  const numbered = prefix === '1. ';
  const kind = (/** @type {string} */ p) =>
    /^\d+[.)] $/.test(p) ? '1. ' : /^[-*+] \[[ xX]\] $/.test(p) ? '- [ ] ' : /^[*+] $/.test(p) ? '- ' : p;
  const has = lines.every((l) => kind(PREFIX.exec(l)?.[2] ?? '') === prefix);
  let i = 0;
  const next = lines.map((line) => {
    const [whole, indent] = /** @type {RegExpExecArray} */ (PREFIX.exec(line));
    const rest = line.slice(whole.length);
    if (has) return indent + rest;
    if (!line.trim() && lines.length > 1) return line;
    return indent + (numbered ? `${++i}. ` : prefix) + rest;
  });
  const body = next.join('\n');
  const shift = (/** @type {number} */ pos) =>
    pos === start && start === end ? Math.max(from, pos + next[0].length - lines[0].length) : pos;
  return {
    text: text.slice(0, from) + body + text.slice(to),
    start: start === end ? shift(start) : from,
    end: start === end ? shift(start) : from + body.length,
  };
}

/**
 * Fences the selected lines as a code block, or removes the fences when the
 * selection is one.
 * @param {Edit} e
 * @returns {Edit}
 */
export function codeBlock({ text, start, end }) {
  const { from, to } = lineRange(text, start, end);
  const body = text.slice(from, to);
  const fenced = /^```[^\n]*\n([\s\S]*)\n```$/.exec(body);
  if (fenced) {
    const inner = fenced[1];
    return { text: text.slice(0, from) + inner + text.slice(to), start: from, end: from + inner.length };
  }
  const open = from > 0 && text[from - 2] !== '\n' ? '\n```\n' : '```\n';
  const inner = body;
  const block = `${open}${inner}\n\`\`\``;
  const at = from + open.length;
  return { text: text.slice(0, from) + block + text.slice(to), start: at, end: at + inner.length };
}

/**
 * Makes the selection a link to url, or, with an empty url, removes the link
 * the cursor is in and keeps its text.
 * @param {Edit} e
 * @param {string} url
 * @returns {Edit}
 */
export function link({ text, start, end }, url) {
  const around = linkAt(text, start);
  if (around) {
    const label = around.label;
    const replacement = url ? `[${label}](${url})` : label;
    return {
      text: text.slice(0, around.from) + replacement + text.slice(around.to),
      start: around.from + (url ? 1 : 0),
      end: around.from + (url ? 1 : 0) + label.length,
    };
  }
  if (!url) return { text, start, end };
  const label = text.slice(start, end) || url;
  return {
    text: `${text.slice(0, start)}[${label}](${url})${text.slice(end)}`,
    start: start + 1,
    end: start + 1 + label.length,
  };
}

/**
 * The link the cursor is in, if any.
 * @param {string} text
 * @param {number} pos
 * @returns {{ from: number, to: number, label: string, url: string } | null}
 */
export function linkAt(text, pos) {
  for (const m of text.matchAll(/(?<!!)\[([^\]\n]*)\]\(([^)\s]*)\)/g)) {
    const from = /** @type {number} */ (m.index);
    const to = from + m[0].length;
    if (pos >= from && pos <= to) return { from, to, label: m[1], url: m[2] };
    if (from > pos) break;
  }
  return null;
}

/**
 * Enter in a list carries the list on: the next item gets the same prefix
 * (numbers count up, a checked box comes back unchecked). Enter on an empty
 * item ends the list. null when Enter should do what it always does.
 * @param {Edit} e
 * @returns {Edit | null}
 */
export function continueList({ text, start, end }) {
  if (start !== end) return null;
  const from = text.lastIndexOf('\n', start - 1) + 1;
  const line = text.slice(from, start);
  const m = /^(\s*)([-*+] \[[ xX]\] |[-*+] |(\d+)([.)]) |> )/.exec(line);
  if (!m) return null;
  if (line === m[0]) {
    // An empty item: leave the list.
    return { text: text.slice(0, from) + text.slice(start), start: from, end: from };
  }
  const marker = m[3]
    ? `${Number(m[3]) + 1}${m[4]} `
    : m[2].replace(/\[[xX]\]/, '[ ]');
  const insert = `\n${m[1]}${marker}`;
  const at = start + insert.length;
  return { text: text.slice(0, start) + insert + text.slice(end), start: at, end: at };
}
