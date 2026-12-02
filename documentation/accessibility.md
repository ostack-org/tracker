# Accessibility

Target: **WCAG 2.2 level AA**, which public-sector buyers (Section 508, EN 301 549, the European Accessibility Act, UK public-sector regulations) ask for as an Accessibility Conformance Report (ACR/VPAT) per release. This page is the status and the test plan. It is honest about what has and has not been tested.

## Automated, in `make web-check`

- Theme contrast: every pair in `web/src/shared/ui/theme/contrast.js` in both themes (text 4.5:1, control borders and focus 3:1).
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

Done: native `<dialog>` modals, landmarks, `lang`, focus ring, reduced motion, error `role="alert"`, token contrast, keyboard path to work item rows.

Open (see the accessibility plan): keyboard alternatives to drag and drop (board, backlog, document tree, column editor, workflow canvas); arrow-key patterns for tabs and menus; `aria-invalid` / `aria-describedby` on fields; skip link, page titles and focus on navigation; colour-only status; target size and reflow pass; forced-colours styles; screen-reader pass; the filled-in ACR.
