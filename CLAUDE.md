# Syncroom

Agentic-first task manager. The web framework and UI kit are the ostack `core` and `ui` repositories, vendored into `web/vendor/` (never edit them there). Go backend and `tm` CLI/MCP server in `backend/`, web app in `web/` (web components, no npm packages).

## Read first

The architecture files are binding. Read the one for the side you change; both are imported below.

- [Backend architecture](backend/ARCHITECTURE.md)
- [Web app architecture](web/ARCHITECTURE.md)
- [Database schema](documentation/database_schema.md): read before changing tables or queries
- [Development roadmap](documentation/development_roadmap.md): phases and their status
- [README](README.md): running, developing, agent setup

@backend/ARCHITECTURE.md
@web/ARCHITECTURE.md

## DDD and SOLID are mandatory

All further development must strictly follow Domain-Driven Design and SOLID. This applies to features, fixes and refactors alike. If a task seems to require breaking a rule, stop and ask; don't work around it, and don't loosen an architecture check to make a change pass. Passing checks is necessary but not sufficient: they cover imports, not design.

### Domain-Driven Design

- Every change belongs to a bounded context: identity, spaces, issues, boards, documents, projects, agents or memory. Backend and web app use the same names. Add a new context only after agreeing on it.
- Business rules and invariants live in `domain/`, expressed in the domain's own terms (space, issue, sprint, rank). Handlers, repositories and components hold none.
- `domain/` is pure: no I/O, database, HTTP or framework code.
- The domain declares repository interfaces (ports); `infrastructure/` implements them.
- Use cases in `application/` check permissions, own the transaction and orchestrate domain code.
- Contexts talk through narrow ports or the owner's use cases (backend), and `index.js`, events or slots (web app). Never reach into another context's storage or internals, and never create a dependency cycle.

### SOLID

- **Single responsibility:** a type, package, composable or component has one reason to change. Split it when it gathers a second.
- **Open/closed:** add a variant (a board type, a field type) as a new implementation or registry entry rather than another branch spread across callers.
- **Liskov substitution:** every implementation of a port honours the same contract, including its errors.
- **Interface segregation:** keep ports small and defined by what the caller needs, such as `spaces.Finder`.
- **Dependency inversion:** domain and application code depend on abstractions. Concrete adapters are wired only in the composition roots (`backend/api`, `web/src/app`).

Don't add abstractions with no current use; SOLID is not a reason for speculative layers.

## Conventions

- A change that adds a table also adds a new migration (never edit an applied one), calls `protect_tenant_table`, and updates `documentation/database_schema.md`.
- Tenant data goes through `db.InTenant`.
- After changing a `.sql` query, run `make generate`. Never hand-edit `backend/infrastructure/postgres/store`.
- Errors callers may see come from `shared/apperr`.
- Accessibility is a requirement (WCAG 2.2 AA, for public-sector buyers): see Accessibility in `web/ARCHITECTURE.md`. A UI change is not done until it works by keyboard and passes `make web-check`.
- UI uses the kit in `@ostack/ui` and theme tokens, not colour literals. Colours picked by people are `#RRGGBB`.
- The web app has no npm packages and no build step; adding one needs a reason the platform cannot meet, so ask first. Format in your editor with `web/.prettierrc.json` and `web/.editorconfig`; Prettier is not installed.
- Update the architecture files and the roadmap when a change makes them wrong.

## Before calling work done

```sh
make lint        # gofmt and vet
make test        # integration and architecture tests (needs Docker)
make web-check   # architecture, whitespace and accessibility checks, unit tests, and types if tsc is installed
```

Run those that cover what changed, and report any failure.
