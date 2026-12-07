// @ts-check
// The formatting toolbar: each tool's icon, label and command on the text.
import { codeBlock, linkAt, link, prefixLines, wrap } from './commands.js';
import { askForText } from '../overlay/dialogs.js';

/** @typedef {import('./commands.js').Edit} Edit */

/**
 * run returns the new text and selection, or null to leave it; a promise when
 * it asks something first.
 * @typedef {{ icon: string, label: string, key?: string,
 *   run: (e: Edit) => Edit | null | Promise<Edit | null> }} Tool
 */

/** @param {Edit} e @returns {Promise<Edit | null>} */
async function addLink(e) {
  const prev = linkAt(e.text, e.start)?.url;
  const url = await askForText({
    title: prev ? 'Edit link' : 'Add link',
    label: 'Link URL (leave empty to remove)',
    value: prev ?? 'https://',
    action: 'Save',
  });
  if (url === null) return null;
  return link(e, url.trim());
}

/** null draws a divider. @type {(Tool | null)[]} */
export const tools = [
  { icon: 'bold', label: 'Bold (Ctrl+B)', key: 'b', run: (e) => wrap(e, '**') },
  { icon: 'italic', label: 'Italic (Ctrl+I)', key: 'i', run: (e) => wrap(e, '_') },
  { icon: 'strikethrough', label: 'Strikethrough', run: (e) => wrap(e, '~~') },
  { icon: 'code', label: 'Inline code', run: (e) => wrap(e, '`') },
  { icon: 'link2', label: 'Link (Ctrl+K)', key: 'k', run: addLink },
  null,
  { icon: 'heading2', label: 'Heading', run: (e) => prefixLines(e, '## ') },
  { icon: 'list', label: 'Bulleted list', run: (e) => prefixLines(e, '- ') },
  { icon: 'list-ordered', label: 'Numbered list', run: (e) => prefixLines(e, '1. ') },
  { icon: 'list-checks', label: 'Checklist', run: (e) => prefixLines(e, '- [ ] ') },
  { icon: 'quote', label: 'Quote', run: (e) => prefixLines(e, '> ') },
  { icon: 'square-code', label: 'Code block', run: codeBlock },
];
