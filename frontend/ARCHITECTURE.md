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

Contexts must not depend on each other in a cycle. When a lower context changes something a higher one shows, it publishes an event (`workItemChanged`), and `app/bootstrap/events.ts` connects the subscribers. When a lower context's screen needs content from a higher one, it offers a slot (the work item dialog's `planning` and `agent` slots).

Live updates come from the server's event stream (`infrastructure/http/eventStream.ts`). `useLiveUpdates` in the issues application, started by the app shell, refreshes the affected queries and publishes `issueChangedLive` for higher contexts.

## Components

- Reach for the kit (`@/shared/ui`) before writing markup for a button, menu, dialog, tab bar, field or panel. A component goes into the kit when it has no business meaning and more than one place can use it.
- A component renders and forwards events. Data loading, saving and rules belong in `application/` or `domain/`.
- Use theme utilities (`bg-surface`, `text-subtle`) or `var(--token)`, not colour literals.

## Themes

A theme is a set of values for the design tokens. To add one:

1. Copy `shared/ui/theme/themes/dark.css` to `<id>.css`, change the selector to `:root[data-theme='<id>']` and set the values.
2. Import it in `shared/ui/styles/index.css`.
3. Add it to `shared/ui/theme/registry.ts`; the theme menu is built from that list.

The architecture check fails if a theme lacks a token another one defines.
