# Stage 1: One record, end to end

## What it does

You create a project, get two secret links, and save an inspection. Anyone who opens a link sees it.

## Read the files in this order

1. `src/core/operation.ts`: what one saved answer looks like, and how it is checked
2. `src/core/form.ts`: fields and form versions
3. `src/core/api.ts`: the messages between browser and server
4. `src/server/worker.ts`: receives each request and finds its route
5. `src/server/project-object.ts`: one instance per project, holding its data
6. `src/server/receive.ts`: the heart of the server, saves operations and returns new ones
7. `src/web/screens/`: the screens

## How a save travels

1. The form turns each answer into an **operation**, such as "site = Harbour Mill".
2. The browser sends them to `POST /api/projects/:id/sync`.
3. The Worker checks size and shape, then calls that project's Durable Object.
4. The Durable Object checks each operation on its own, so one bad answer cannot block the rest.
5. SQLite gives each accepted operation the next position in the log.
6. The reply lists what was accepted and anything new.

## Why it is built this way

- **Why store operations, not rows?** Overwriting a row destroys what was there. Keeping every edit lets later stages find conflicts and translate old answers.
- **Why a Durable Object?** It is a small server with its own SQLite database. There is exactly one per project, so writes happen in one clear order without locks between machines.
- **Why is the token after `#`?** Browsers never send that part of an address to a server, so it stays out of page logs. The app then removes it from the address bar.
- **Why hash tokens?** Someone who reads the database still cannot open a project.
- **Why the same error for a wrong link and a missing project?** Otherwise a stranger could discover which projects exist.

## Decision and rejected alternative

**Chosen:** one endpoint that both sends and receives.
**Rejected:** separate upload and download endpoints. That needs two requests each time, uses the free limit faster, and allows one half to succeed without the other.
