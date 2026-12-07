# Accessibility

Target: **WCAG 2.2 level AA**, which public-sector buyers (Section 508, EN 301 549, the European Accessibility Act, UK public-sector regulations) ask for as an Accessibility Conformance Report (ACR/VPAT) per release. This page is the status and the test plan. It is honest about what has and has not been tested.

## Automated, in `make web-check`

- Theme contrast: every pair in `src/theme/contrast.js` in ostack ui (checked there) in both themes (text 4.5:1, control borders and focus 3:1).
- Static template checks (`web/scripts/check-a11y.mjs`): icon-only buttons need a name, images need alt, no positive `tabindex`, no clickable non-controls.

These catch regressions. They cannot show that a screen is usable.

## Manual test matrix (before each release)

| Check | How |
|:--|:--|
| Keyboard only | Sign in, set up, create / open / edit a work item, move a card, reorder a document, workflow editor, settings. No pointer. |
| Screen readers | NVDA + Firefox, JAWS + Chrome, VoiceOver + Safari on the top journeys |
| Zoom and reflow | 200% text, 400% zoom / 320px wide (the board, timeline and tables scroll in two dimensions: documented exception, 1.4.10) |
| Forced colours | Windows High Contrast |
| Reduced motion | OS setting on |

## Status (what is known)

Done and checked by the automated gate:
- Theme contrast in both themes, including avatar initials; input borders and focus at 3:1.
- Icon-only buttons are named, images have alt, no positive tabindex, no clickable non-controls.

Done, not yet checked by a person with a keyboard or screen reader:
- Native `<dialog>` modals, landmarks, `lang`, focus ring, reduced motion, forced-colours styles.
- Skip link; the tab title, focus and an announcement on every page change.
- Tabs: one tab stop, arrow keys, Home and End. The Markdown toolbar keeps every button in the tab order and adds arrow keys, because Firefox's checker fails the toolbar pattern's `tabindex="-1"` buttons. Menus and popovers: `aria-haspopup`, `aria-expanded`, arrow keys, focus in on open and back to the trigger on close.
- Fields: `aria-required`, `aria-invalid`, and help and error text linked with `aria-describedby` (`ui-field` `help` and `error`).
- Work item rows are real links (list, backlog, sub-tasks, links, For you, board cards).
- Alternatives to drag and drop, with announcements: a Move menu on board cards (move to a column), on backlog rows (to the top, the bottom, another sprint or the backlog); Alt+Up/Down on documents and a Move up/down menu on groups; Move left/right on board columns; Add transition and the panels beside the workflow canvas.
- Avatars, type and priority icons have text names; priority and type differ by shape as well as colour.

Open:
- A person has to test with NVDA, JAWS and VoiceOver, keyboard only, 200% text, 320px / 400% zoom and forced colours. Nothing above has been verified that way.
- Per-field error text (`ui-field` `error`) exists, but most forms still show one error beside the form (`role="alert"`), which meets 3.3.1 but is less precise.
- Tabs do not yet point at their panels with `aria-controls`.
- The board, timeline and wide tables scroll sideways by design (WCAG 1.4.10 two-dimensional layout exception); their scroll regions are not yet labelled.
- Moving a document into another group by keyboard is in the document's own Group menu, not the sidebar.
- The workflow canvas moves nodes by pointer only; positions are layout, not content, and Tidy up plus every edit is available without the canvas.
- The filled-in ACR/VPAT.
