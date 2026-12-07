# Web app architecture

The web app has no npm packages and no build step: native ES modules found through the import map in `index.html` (`@/` is `/src/`, `@ostack/core/` and `@ostack/ui/` are `/vendor/core/` and `/vendor/ui/`), web components, plain JavaScript with JSDoc types (`// @ts-check`, `jsconfig.json`) and hand-written CSS. The Go server serves the files from `WEB_DIR`. Node is used only to run the checks; a type check runs if `tsc` is installed.

``
src/
  app/                    composition root: start-up, router, shell, pages made of several contexts
  domain/<context>/       types (JSDoc) and rules in plain JavaScript
  application/<context>/  queries, commands and screen logic (composables)
  infrastructure/
    api/<context>/        the context's API calls
    http/                 the HTTP client
  presentation/<context>/ components and routes.js (pages, loaded lazily)
  shared/                 code the contexts share: domain/ lib/ composables/
vendor/                   copies of ostack core and ui; never edited here
  core/                   the framework: reactive/ query/ router/
  ui/                     the component kit, styles, themes, fonts, icons and lib/
``

## ostack core and ui

The framework and the kit have their own repositories, checked out beside this one (`../core`, `../ui`). To change them, edit and commit there, run their `make check`, then `make vendor` here and commit `web/vendor/` (`web/vendor/VERSIONS` records the commits). They know nothing of the tracker. Tracker-only styles live in `src/app/styles/`.

The contexts are identity, spaces, issues, boards, documents, projects, agents and memory, the same as in the backend. The `index.js` of a context's folder in a layer is what other contexts may use of it.

## Rules

`node scripts/check-architecture.mjs` checks these (and whitespace), and `make web-check` runs it.

| Code in | May import |
|:--|:--|
| `shared/` | `shared/`, `@ostack/` |
| `infrastructure/http/` | `shared/`, `@ostack/` |
| `domain/` | its own domain, `shared/domain`, `shared/lib`, `@ostack/ui/lib/`, other domains' `index.js`; no packages |
| `infrastructure/api/` | its own API calls and domain, other domains' `index.js`, `shared/`, the HTTP client |
| `application/` | its own application, API calls and domain, other contexts' application and domain `index.js`, `shared/`, the HTTP client |
| `presentation/` | its own presentation, application and domain, other contexts' `index.js` in those layers, `shared/` |
| `app/` | everything but `infrastructure/api/`, and a context only through `index.js` or `routes.js` |

Contexts must not depend on each other in a cycle. When a lower context changes something a higher one shows, it publishes an event (`workItemChanged`), and `app/bootstrap/events.js` connects the subscribers. When a lower context's screen needs content from a higher one, it offers a slot (the work item dialog's `planning` and `agent` slots). Pages made of several contexts are put together in `app/`: a space's settings page is the issues settings with the spaces' General and Members sections in its `section` slot.

Live updates come from the server's event stream (`infrastructure/http/eventStream.js`). `useLiveUpdates` in the issues application, started by the app shell, refreshes the affected queries and publishes `issueChangedLive` for higher contexts.

## Components

- Reach for the kit (`@ostack/ui/index.js`) before writing markup for a button, menu, dialog, tab bar, field or panel. A component goes into the kit when it has no business meaning and more than one place can use it.
- A component renders and forwards events. Data loading, saving and rules belong in `application/` or `domain/`.
- Use theme utilities (`bg-surface`, `text-subtle`) or `var(--token)`, not colour literals.

Components are light-DOM custom elements on `Component` (`@ostack/core/reactive/component.js`). State is signals (`signal`, `computed`, `effect`); templates are `html` tagged templates that update only the parts they bind.

- A component declares `static props` (each becomes a signal on `this.props`) and `setup()`, which runs once and returns a template. Name the element with a context prefix and `define()` it; two components must not share a tag (the second is ignored, and `define` warns).
- Two-way values are a `.value` property and an `update` event carrying the new value. Events from `emit` don't bubble, so a nested popover's `close` never reaches an outer listener.
- A component adds its own classes with `classList.add`, so classes its parent gives the element survive.
- Named content is children with `slot="name"`; `this.slot()` returns only children without a `slot` attribute, so wrap a named child in a plain element when handing it on to a default slot. Content that needs arguments or should render lazily is a render-function property (`.trigger`, `.content`, `.option`, the dialog's `.planning` and `.agent`).
- On a custom element a function given to a `.prop` binding is assigned as it is (that is how render functions work). To bind a reactive value, pass a signal or wrap it: `.value=${computed(() => …)}`. On native elements a function is called reactively.
- `style="…"` as a string is forbidden by the page's Content-Security-Policy; bind `style=${() => ({ left: '4px' })}` or an object, which goes through the CSSOM. Static styling is classes.
- Children find their parent's state with a context helper: the parent exposes `context` and the child calls `useX(this)`, which looks up `this.closest('parent-tag')` (`useDocs`, `useBoard`, `useTimelineContext` and the like).
- `html` sets text as text; the Markdown renderer is the only `innerHTML`, and it escapes source HTML and allows only `http`, `https`, `mailto` and relative links.
- Data comes from `@ostack/core/query` (`query`, `mutation`, `invalidate`, `setQueryData`); routes from `@ostack/core/router` (`useRoute`, `navigate`, `<router-outlet>`).
- An element with `data-close` inside a popover or modal closes it. Modals open when added and emit `close` once their leave transition ends; the owner then removes them.
- Buttons are classes from `btn()` (`btn btn-primary`), and a menu item is the `menuItem()` template helper: stateless pieces aren't elements. A table row can't be a custom element, so rows are stateless functions.
- What a kit component needs beyond the utilities lives in `ui/src/styles/kit.css`; a one-off value belongs there, not in a new utility. `/kit` shows every component; check it in both themes after changing one.

## Design system

Use these before writing the classes out again; they live in `ui/src/styles/components.css`.

| For | Use |
|:--|:--|
| Page spacing and title | `.page` with `ui-page-header` (title, `actions` and `description` slots) |
| Headings | `.page-title` (dialogs too), `.section-title`, `.group-title`, `.eyebrow` |
| A bordered box | `.card`, plus `.card-link` when it opens something |
| Nothing to show | `.empty`; a section with nothing at all yet shows `ui-welcome` |
| Errors | `ui-error-banner` for a failed action, `.error-text` with `role="alert"` beside a form or list |
| Links | `.link` in text, `.row-link` for a name in a table |
| Sizes | buttons `sm`, default, `lg`; inputs `.input-sm`, `.input`, `.input-lg`; dialogs `sm`, `md`, `lg` |
| Text | Tailwind's scale, plus `text-micro`, `text-compact` and `text-lead` |
| Questions | `askToConfirm` and `askForText`, never `confirm()` or `prompt()` |
| Setup and sign-in | `ui-onboarding`; `.display-title` is for it and `ui-welcome` only |

Table rows are `h-10`. Colours people pick are `#RRGGBB`.

## Themes

A theme is a set of values for the design tokens. Themes belong to ostack ui; its README says how to add one.

## Accessibility

The target is WCAG 2.2 level AA (the core of Section 508, EN 301 549 and the European Accessibility Act). A component or screen is not done until it meets these:

- **Keyboard:** everything a pointer can do, a keyboard can. Use `<button>` and `<a href>`, never a `div` with `@click`. A clickable table row holds a real link for the same action (`issueHref(key)` for work items). Drag and drop always has a non-drag alternative.
- **Names:** an icon-only button has `aria-label`; an input has a visible `<label>`, or `aria-labelledby` pointing at visible text (an icon label such as the search magnifier or the title pencil counts; `aria-label` or hidden label text alone is what Firefox's checker warns about); an image has `alt`. Colour never carries meaning alone: pair it with text or a distinct icon.
- **Contrast:** theme tokens must keep 4.5:1 for text and 3:1 for control borders and focus. `ui/src/theme/contrast.js` lists the pairs and `contrast.test.js` holds every theme to them, so a new theme or token change fails ui's `make check` rather than a user.
- **Focus:** the focus ring (`:focus-visible`) is never removed without a replacement the user can see; dialogs use native `<dialog>` so focus is trapped and returned.
- **Motion:** respect `prefers-reduced-motion`.
- `scripts/check-a11y.mjs` catches nameless icon buttons, images without alt, positive tabindex and clickable non-controls. It runs in `make web-check`. It does not replace testing with a keyboard and a screen reader; the test matrix and the conformance report are in `documentation/accessibility.md`.

