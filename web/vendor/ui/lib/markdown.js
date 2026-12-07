// @ts-check
// Markdown to HTML, for descriptions, comments and documents. It covers what
// people write in a task manager: CommonMark's headings, paragraphs, emphasis,
// code, links, images, block quotes, lists and rules, plus GitHub's tables,
// task lists, strikethrough and bare links.
//
// The output is safe to put in innerHTML: HTML in the source is shown as text,
// and links and images keep only http, https, mailto (links) and relative URLs.

/** @param {string} s */
export const escapeHtml = (s) =>
  s.replace(/[&<>"']/g, (c) =>
    c === '&' ? '&amp;' : c === '<' ? '&lt;' : c === '>' ? '&gt;' : c === '"' ? '&quot;' : '&#39;',
  );

/**
 * A URL that is safe to link to, or null. Control characters and spaces are
 * dropped first, as browsers do, so "java\tscript:" is caught.
 * @param {string} url
 * @param {boolean} [image] images may not use mailto
 * @returns {string | null}
 */
export function safeUrl(url, image = false) {
  const clean = url.replace(/[\x00-\x20\x7f]/g, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(clean)?.[1]?.toLowerCase();
  if (!scheme) return clean;
  if (scheme === 'http' || scheme === 'https' || (scheme === 'mailto' && !image)) return clean;
  return null;
}

const FENCE = /^ {0,3}(`{3,}|~{3,})\s*([^`\s]*)[^`]*$/;
const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const QUOTE = /^ {0,3}> ?/;
const ITEM = /^( {0,3})([-*+]|\d{1,9}[.)])(?:([ \t]+)(.*))?$/;
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/;
const TABLE_DELIMITER = /^ {0,3}\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;

/** @param {string} line */
const blank = (line) => line.trim() === '';
/** @param {string} line */
const indentOf = (line) => /^ */.exec(line)?.[0].length ?? 0;

/**
 * Whether a line starts a block that ends a paragraph. A numbered item ends one
 * only when it is numbered 1, so "2019. was a year" stays text.
 * @param {string} line
 */
function interrupts(line) {
  if (FENCE.test(line) || HEADING.test(line) || RULE.test(line) || QUOTE.test(line)) return true;
  const m = ITEM.exec(line);
  return !!m && !!m[4]?.trim() && (/^[-*+]$/.test(m[2]) || /^1[.)]$/.test(m[2]));
}

/**
 * Renders Markdown as HTML.
 * @param {string} source
 * @returns {string}
 */
export function renderMarkdown(source) {
  const lines = source
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/^\t+/, (t) => '    '.repeat(t.length)));
  return blocks(lines, false);
}

/**
 * @param {string[]} lines
 * @param {boolean} tight paragraphs without <p>, as in a tight list
 * @returns {string}
 */
function blocks(lines, tight) {
  /** @type {string[]} */
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (blank(line)) {
      i++;
      continue;
    }

    const fence = FENCE.exec(line);
    if (fence) {
      const [, marks, lang] = fence;
      const indent = indentOf(line);
      const code = [];
      for (i++; i < lines.length; i++) {
        const close = new RegExp(`^ {0,3}${marks[0]}{${marks.length},}[ \\t]*$`);
        if (close.test(lines[i])) {
          i++;
          break;
        }
        code.push(lines[i].replace(new RegExp(`^ {0,${indent}}`), ''));
      }
      const cls = /^[\w+#.-]+$/.test(lang) ? ` class="language-${escapeHtml(lang)}"` : '';
      out.push(`<pre><code${cls}>${escapeHtml(code.join('\n'))}${code.length ? '\n' : ''}</code></pre>`);
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const level = heading[1].length;
      out.push(`<h${level}>${inline(heading[2] ?? '')}</h${level}>`);
      i++;
      continue;
    }

    if (RULE.test(line)) {
      out.push('<hr>');
      i++;
      continue;
    }

    if (QUOTE.test(line)) {
      const inner = [];
      while (i < lines.length && !blank(lines[i])) {
        if (QUOTE.test(lines[i])) inner.push(lines[i].replace(QUOTE, ''));
        else if (inner.length && !blank(inner[inner.length - 1]) && !interrupts(lines[i]))
          inner.push(lines[i]);
        else break;
        i++;
      }
      out.push(`<blockquote>\n${blocks(inner, false)}\n</blockquote>`);
      continue;
    }

    if (ITEM.test(line)) {
      i = list(lines, i, out);
      continue;
    }

    if (line.includes('|') && i + 1 < lines.length && TABLE_DELIMITER.test(lines[i + 1])) {
      const done = table(lines, i, out);
      if (done > i) {
        i = done;
        continue;
      }
    }

    const para = [line.trimStart()];
    for (i++; i < lines.length; i++) {
      const next = lines[i];
      if (blank(next) || interrupts(next)) break;
      const setext = SETEXT.exec(next);
      if (setext) {
        const level = setext[1][0] === '=' ? 1 : 2;
        out.push(`<h${level}>${inline(para.join('\n'))}</h${level}>`);
        para.length = 0;
        i++;
        break;
      }
      para.push(next.trimStart());
    }
    if (para.length) {
      const text = inline(para.join('\n').trimEnd());
      out.push(tight ? text : `<p>${text}</p>`);
    }
  }
  return out.join('\n');
}

/**
 * A list starting at lines[start]; returns the index after it.
 * @param {string[]} lines
 * @param {number} start
 * @param {string[]} out
 */
function list(lines, start, out) {
  const first = /** @type {RegExpExecArray} */ (ITEM.exec(lines[start]));
  const ordered = /\d/.test(first[2]);
  const kind = ordered ? first[2].slice(-1) : first[2];
  /** @type {string[][]} */
  const items = [];
  let loose = false;
  let i = start;
  while (i < lines.length) {
    const m = ITEM.exec(lines[i]);
    if (!m || RULE.test(lines[i])) break;
    if ((ordered ? m[2].slice(-1) : m[2]) !== kind || /\d/.test(m[2]) !== ordered) break;
    const spaces = m[3] ?? '';
    const width = m[1].length + m[2].length + (spaces.length > 4 || !m[4] ? 1 : spaces.length);
    const body = [spaces.length > 4 ? ' '.repeat(spaces.length - 1) + (m[4] ?? '') : (m[4] ?? '')];
    for (i++; i < lines.length; i++) {
      const l = lines[i];
      if (blank(l)) body.push('');
      else if (indentOf(l) >= width) body.push(l.slice(width));
      else if (!blank(body[body.length - 1]) && !interrupts(l) && !ITEM.test(l))
        body.push(l.trim());
      else break;
    }
    let trailing = 0;
    while (body.length > 1 && blank(body[body.length - 1])) body.pop(), trailing++;
    // Blank lines between the item's own blocks, or before the next item, make the list loose.
    for (let j = 1; j < body.length; j++) if (blank(body[j - 1]) && /^\S/.test(body[j])) loose = true;
    items.push(body);
    if (trailing && i < lines.length && ITEM.test(lines[i])) loose = true;
    if (trailing && !(i < lines.length && ITEM.test(lines[i]))) break;
  }
  const tag = ordered ? 'ol' : 'ul';
  const number = ordered ? parseInt(first[2], 10) : 1;
  const startAttr = ordered && number !== 1 ? ` start="${number}"` : '';
  const html = items.map((body) => {
    const task = /^\[([ xX])\](?:[ \t]+|$)/.exec(body[0]);
    if (!task) return `<li>${blocks(body, !loose)}</li>`;
    body[0] = body[0].slice(task[0].length);
    const checked = task[1] === ' ' ? '' : ' checked';
    return `<li class="task"><input type="checkbox" disabled${checked}> ${blocks(body, !loose)}</li>`;
  });
  out.push(`<${tag}${startAttr}>\n${html.join('\n')}\n</${tag}>`);
  return i;
}

/**
 * Splits a table row on the pipes outside code spans and not escaped.
 * @param {string} row
 * @returns {string[]}
 */
function cells(row) {
  let s = row.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  /** @type {string[]} */
  const out = [];
  let cell = '';
  let ticks = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && s[i + 1] === '|') {
      cell += ticks ? '\\|' : '|';
      i++;
    } else if (c === '`') {
      let n = 1;
      while (s[i + n] === '`') n++;
      ticks = ticks === n ? 0 : ticks || n;
      cell += '`'.repeat(n);
      i += n - 1;
    } else if (c === '|' && !ticks) {
      out.push(cell.trim());
      cell = '';
    } else cell += c;
  }
  out.push(cell.trim());
  return out;
}

/**
 * A GitHub table at lines[start]; returns the index after it, or start when the
 * header and delimiter rows disagree.
 * @param {string[]} lines
 * @param {number} start
 * @param {string[]} out
 */
function table(lines, start, out) {
  const head = cells(lines[start]);
  const align = cells(lines[start + 1]).map((d) =>
    d.startsWith(':') && d.endsWith(':')
      ? 'center'
      : d.endsWith(':')
        ? 'right'
        : d.startsWith(':')
          ? 'left'
          : '',
  );
  if (head.length !== align.length) return start;
  /** @param {string} tagName @param {string[]} row */
  const tr = (tagName, row) =>
    `<tr>${align
      .map((a, k) => {
        const cls = a ? ` class="align-${a}"` : '';
        return `<${tagName}${cls}>${inline(row[k] ?? '')}</${tagName}>`;
      })
      .join('')}</tr>`;
  const body = [];
  let i = start + 2;
  for (; i < lines.length && !blank(lines[i]) && !interrupts(lines[i]); i++)
    body.push(tr('td', cells(lines[i])));
  out.push(
    `<table>\n<thead>${tr('th', head)}</thead>${body.length ? `\n<tbody>${body.join('')}</tbody>` : ''}\n</table>`,
  );
  return i;
}

const PUNCTUATION = /[!-/:-@[-`{-~]/;

/**
 * Inline Markdown as HTML.
 * @param {string} text
 * @param {boolean} [inLink] links inside link text stay text
 * @returns {string}
 */
function inline(text, inLink = false) {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const c = text[i];

    if (c === '\\') {
      if (text[i + 1] === '\n') {
        out += '<br>\n';
        i += 2;
        continue;
      }
      if (text[i + 1] && PUNCTUATION.test(text[i + 1])) {
        out += escapeHtml(text[i + 1]);
        i += 2;
        continue;
      }
    }

    if (c === '`') {
      let n = 1;
      while (text[i + n] === '`') n++;
      const ticks = '`'.repeat(n);
      let end = i + n;
      for (;;) {
        end = text.indexOf(ticks, end);
        if (end < 0 || text[end + n] !== '`') break;
        while (text[end] === '`') end++;
      }
      if (end < 0) {
        out += ticks;
        i += n;
        continue;
      }
      let code = text.slice(i + n, end).replace(/\n/g, ' ');
      if (/^ .*[^ ].* $/.test(code)) code = code.slice(1, -1);
      out += `<code>${escapeHtml(code)}</code>`;
      i = end + n;
      continue;
    }

    if (c === '<') {
      const auto = /^<([a-z][a-z0-9+.-]{1,31}:[^\s<>]*|[\w.!#$%&'*+/=?^`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+)>/i.exec(
        text.slice(i),
      );
      if (auto && !inLink) {
        const isMail = !/:/.test(auto[1]);
        const href = safeUrl(isMail ? `mailto:${auto[1]}` : auto[1]);
        out += href ? link(href, escapeHtml(auto[1]), '') : escapeHtml(auto[0]);
        i += auto[0].length;
        continue;
      }
    }

    if (c === '!' && text[i + 1] === '[') {
      const found = linkAt(text, i + 1);
      if (found) {
        const src = safeUrl(found.dest, true);
        const alt = escapeHtml(plain(found.label));
        out += src
          ? `<img src="${escapeHtml(src)}" alt="${alt}"${found.title ? ` title="${escapeHtml(found.title)}"` : ''}>`
          : alt;
        i = found.end;
        continue;
      }
    }

    if (c === '[' && !inLink) {
      const found = linkAt(text, i);
      if (found) {
        const href = safeUrl(found.dest);
        const label = inline(found.label, true);
        out += href ? link(href, label, found.title) : label;
        i = found.end;
        continue;
      }
    }

    if ((c === 'h' || c === 'H') && !inLink && !/[\w]/.test(text[i - 1] ?? '')) {
      const bare = /^https?:\/\/[^\s<]+/i.exec(text.slice(i));
      if (bare) {
        let url = bare[0];
        // Trailing punctuation ends the sentence, not the link, and so does an
        // unmatched closing parenthesis.
        for (;;) {
          const last = url[url.length - 1];
          if (/[.,:;!?'"*_~]/.test(last)) url = url.slice(0, -1);
          else if (last === ')' && (url.match(/\(/g)?.length ?? 0) < (url.match(/\)/g)?.length ?? 0))
            url = url.slice(0, -1);
          else break;
        }
        const href = safeUrl(url);
        out += href ? link(href, escapeHtml(url), '') : escapeHtml(url);
        i += url.length;
        continue;
      }
    }

    if (c === '*' || c === '_' || c === '~') {
      const em = emphasis(text, i, inLink);
      if (em) {
        out += em.html;
        i = em.end;
        continue;
      }
      // A run that opens nothing is text, all of it, so "***" isn't re-read.
      let n = 1;
      while (text[i + n] === c) n++;
      out += escapeHtml(c.repeat(n));
      i += n;
      continue;
    }

    if (c === '\n') {
      if (/ {2,}$/.test(out)) out = `${out.replace(/ +$/, '')}<br>`;
      else out = out.replace(/ +$/, '');
      out += '\n';
      i++;
      continue;
    }

    out += escapeHtml(c);
    i++;
  }
  return out;
}

/**
 * @param {string} href already checked by safeUrl
 * @param {string} label HTML
 * @param {string} title
 */
function link(href, label, title) {
  const external = /^(?:https?:)?\/\//i.test(href);
  const extra = external ? ' target="_blank" rel="noopener noreferrer nofollow"' : '';
  const t = title ? ` title="${escapeHtml(title)}"` : '';
  return `<a href="${escapeHtml(href)}"${t}${extra}>${label}</a>`;
}

/**
 * Text without Markdown, for an image's alt.
 * @param {string} s
 */
const plain = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_~`]/g, '');

/**
 * A [label](destination "title") starting at text[start] === '['.
 * @param {string} text
 * @param {number} start
 * @returns {{ label: string, dest: string, title: string, end: number } | null}
 */
function linkAt(text, start) {
  let depth = 0;
  let i = start;
  for (; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') i++;
    else if (c === '`') {
      const close = text.indexOf('`', i + 1);
      if (close > 0) i = close;
    } else if (c === '[') depth++;
    else if (c === ']' && --depth === 0) break;
  }
  if (i >= text.length || text[i + 1] !== '(') return null;
  const label = text.slice(start + 1, i);
  let j = i + 2;
  while (text[j] === ' ' || text[j] === '\n') j++;
  let dest = '';
  if (text[j] === '<') {
    const close = text.indexOf('>', j);
    if (close < 0 || text.slice(j, close).includes('\n')) return null;
    dest = text.slice(j + 1, close);
    j = close + 1;
  } else {
    let parens = 0;
    for (; j < text.length; j++) {
      const c = text[j];
      if (c === '\\' && text[j + 1] && PUNCTUATION.test(text[j + 1])) {
        dest += text[++j];
        continue;
      }
      if (/\s/.test(c)) break;
      if (c === '(') parens++;
      else if (c === ')') {
        if (parens === 0) break;
        parens--;
      }
      dest += c;
    }
  }
  let title = '';
  const titled = /^[ \n]+("((?:\\.|[^"\\])*)"|'((?:\\.|[^'\\])*)'|\(((?:\\.|[^)\\])*)\))/.exec(
    text.slice(j),
  );
  if (titled) {
    title = (titled[2] ?? titled[3] ?? titled[4] ?? '').replace(/\\([!-/:-@[-`{-~])/g, '$1');
    j += titled[0].length;
  }
  while (text[j] === ' ' || text[j] === '\n') j++;
  if (text[j] !== ')') return null;
  return { label, dest, title, end: j + 1 };
}

/**
 * **strong**, *em*, __strong__, _em_ or ~~strike~~ at text[start]. An opening
 * run must be followed by text, a closing one preceded by it; underscores also
 * may not open or close inside a word.
 * @param {string} text
 * @param {number} start
 * @param {boolean} inLink
 * @returns {{ html: string, end: number } | null}
 */
function emphasis(text, start, inLink) {
  const c = text[start];
  let run = 1;
  while (text[start + run] === c) run++;
  const options = c === '~' ? (run === 2 ? [2] : []) : run >= 3 ? [2, 1] : [run];
  for (const n of options) {
    const marks = c.repeat(n);
    const after = text[start + n] ?? '';
    if (!after || /\s/.test(after)) continue;
    if (c === '_' && /[\p{L}\p{N}]/u.test(text[start - 1] ?? '')) continue;
    let from = start + n;
    for (;;) {
      let end = text.indexOf(marks, from);
      if (end < 0) break;
      // In "***a***" strong closes on the run's last two stars, leaving em inside.
      if (n === 2) while (text[end + n] === c) end++;
      const before = text[end - 1];
      const next = text[end + n] ?? '';
      const inCode = (text.slice(start, end).match(/`/g)?.length ?? 0) % 2 === 1;
      const ok =
        end > start + n &&
        !/\s/.test(before) &&
        !inCode &&
        (c !== '_' || !/[\p{L}\p{N}]/u.test(next)) &&
        // "**a*" must not close strong on the em's single star.
        (n !== 1 || next !== c || text[end + 2] === c);
      if (ok) {
        const tag = c === '~' ? 'del' : n === 2 ? 'strong' : 'em';
        const inner = inline(text.slice(start + n, end), inLink);
        return { html: `<${tag}>${inner}</${tag}>`, end: end + n };
      }
      from = end + 1;
    }
  }
  return null;
}
