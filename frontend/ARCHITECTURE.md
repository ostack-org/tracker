# Web app architecture

```
src/
  app/                    composition root: start-up, router, shell, pages made of several contexts
  domain/<context>/       types and rules in plain TypeScript
  application/<context>/  queries, commands and screen logic (composables)
  infrastructure/
    api/<context>/        the context's API calls
    http/                 the HTTP client
  presentation/<context>/ components and routes.ts (pages, loaded lazily)
  shared/                 code with no business meaning
    ui/                   the component kit, styles and themes
    domain/ lib/ composables/
```

The contexts are identity, spaces, issues, boards, documents, projects, agents and memory, the same as in the backend. The `index.ts` of a context's folder in a layer is what other contexts may use of it.

## Rules

`npm run lint:arch` checks these, and `npm run build` runs it.

| Code in | May import |
|:--|:--|
| `shared/` | `shared/` |
| `infrastructure/http/` | `shared/` |
| `domain/` | its own domain, `shared/domain`, `shared/lib`, other domains' `index.ts`; no packages |
| `infrastructure/api/` | its own API calls and domain, other domains' `index.ts`, `shared/`, the HTTP client |
| `application/` | its own application, API calls and domain, other contexts' application and domain `index.ts`, `shared/`, the HTTP client |
| `presentation/` | its own presentation, application and domain, other contexts' `index.ts` in those layers, `shared/` |
| `app/` | everything but `infrastructure/api/`, and a context only through `index.ts` or `routes.ts` |

Contexts must not depend on each other in a cycle. When a lower context changes something a higher one shows, it publishes an event (`workItemChanged`), and `app/bootstrap/events.ts` connects the subscribers. When a lower context's screen needs content from a higher one, it offers a slot (the work item dialog's `planning` and `agent` slots). Pages made of several contexts are put together in `app/`: a space's settings page is the issues settings with the spaces' General and Members sections in its `section` slot.

Live updates come from the server's event stream (`infrastructure/http/eventStream.ts`). `useLiveUpdates` in the issues application, started by the app shell, refreshes the affected queries and publishes `issueChangedLive` for higher contexts.

## Components

- Reach for the kit (`@/shared/ui`) before writing markup for a button, menu, dialog, tab bar, field or panel. A component goes into the kit when it has no business meaning and more than one place can use it.
- A component renders and forwards events. Data loading, saving and rules belong in `application/` or `domain/`.
- Use theme utilities (`bg-surface`, `text-subtle`) or `var(--token)`, not colour literals.

## Design system

Use these before writing the classes out again; they live in `shared/ui/styles/components.css`.

| For | Use |
|:--|:--|
| Page spacing and title | `.page` with `UiPageHeader` (title, `actions` and `description` slots) |
| Headings | `.page-title` (dialogs too), `.section-title`, `.group-title`, `.eyebrow` |
| A bordered box | `.card`, plus `.card-link` when it opens something |
| Nothing to show | `.empty`; a section with nothing at all yet shows `UiWelcome` |
| Errors | `UiErrorBanner` for a failed action, `.error-text` with `role="alert"` beside a form or list |
| Links | `.link` in text, `.row-link` for a name in a table |
| Sizes | buttons `sm`, default, `lg`; inputs `.input-sm`, `.input`, `.input-lg`; dialogs `sm`, `md`, `lg` |
| Text | Tailwind's scale, plus `text-micro`, `text-compact` and `text-lead` |
| Questions | `askToConfirm` and `askForText`, never `confirm()` or `prompt()` |
| Setup and sign-in | `UiOnboarding`; `.display-title` is for it and `UiWelcome` only |

Table rows are `h-10`.

## Themes

A theme is a set of values for the design tokens. To add one:

1. Copy `shared/ui/theme/themes/dark.css` to `<id>.css`, change the selector to `:root[data-theme='<id>']` and set the values.
2. Import it in `shared/ui/styles/index.css`.
3. Add it to `shared/ui/theme/registry.ts`; the theme menu is built from that list.

The architecture check fails if a theme lacks a token another one defines.
