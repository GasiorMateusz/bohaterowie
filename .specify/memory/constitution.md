# Bohaterowie Constitution

## Core Principles

### I. Server Authority and Hidden Information

- The server MUST own all game rules, the domain model, and match state.
- Authoritative logic MUST NOT move to the client or to `packages/shared`.
- The client MAY preview an action locally, but only the server approves it.
- Hidden opponent data MUST NOT reach a client through synchronized state, messages, errors, or
  caches.
- A command MUST either return a complete new result or an error. A rejected command MUST leave
  state unchanged.

Rationale: two players share one match, so fairness depends on a single source of truth and on
each client receiving only what its player is allowed to know.

### II. Modular Monolith with Public Module APIs

- The server MUST remain one application. Domains are modules, not services or workspaces.
- Each module MUST have one cohesive responsibility and a public `index.ts` entry point. Other
  modules MUST NOT import its private files.
- Cross-domain work MUST go through public APIs or use cases, and dependencies MUST be acyclic.
- The domain MUST NOT depend on Express, Colyseus, Phaser, the DOM, or I/O.
- Colyseus Schema is a transport format. An adapter MUST map the filtered player view to it.
- `packages/shared` MUST contain only contracts, DTOs, and protocol types. A contract change MUST
  update the client, the server, and the tests together.
- Phaser scenes MUST stay thin, with rendering and input, view state, and the network adapter
  separated.
- A global event bus, a new domain module, or a new layer MUST be justified by a concrete need.

Rationale: clear boundaries let mechanics change without the operating cost of several services.

### III. Single Responsibility and Smallest Change

- Each file, module, and function MUST have one cohesive responsibility. Code is split when it
  mixes distinct rules or roles, not because it passes a line count.
- A change MUST be the smallest one that meets the requirement, and existing helpers MUST be
  reused before new ones are written.
- Unrelated issues MUST NOT be fixed in the same change, and other people's work MUST NOT be
  overwritten.
- Empty directories, global `utils`, and duplicated rules MUST NOT be introduced.

Rationale: a POC needs small, reviewable changes and little speculative structure.

### IV. Tested Behavior (NON-NEGOTIABLE)

- Every new or fixed behavior MUST have a test that would fail if the behavior broke, including an
  important edge case.
- Domain rules MUST be tested deterministically, with injected time and randomness, and without
  starting Express or Colyseus.
- Unit tests MUST sit next to the code. Integration tests MUST be kept separately.
- Validation that was not performed MUST NOT be claimed.

Rationale: an authoritative ruleset can only be changed safely if its behavior is reproducible.

### V. Strict Types and Explicit Errors

- Code MUST use strict TypeScript with type guards. `any` and unjustified type assertions MUST NOT
  be used.
- Errors MUST be surfaced explicitly. Broad `catch` blocks, silent fallbacks, and success-shaped
  failures MUST NOT be used.
- Code, identifiers, and comments MUST be in English. Comments are only for non-obvious decisions.
- Prettier is the only formatter: single quotes, no semicolons, LF line endings.

Rationale: hidden failures in a networked match show up as desynchronized or unfair play.

## POC Constraints

- The project is a two-player mobile game POC played on a local network. It is an npm monorepo
  with a Node.js, Express, and Colyseus server, a Vite and Phaser client, and
  `packages/shared`.
- Match state is kept in RAM.
- The following MUST NOT be changed without the project owner's agreement: server authority, the
  communication schema, Fog of War, session storage, POC scope, UX, reconnection behavior, and
  balance.
- Databases, accounts, external services, TLS, microservices, and heavyweight monorepo tooling
  MUST NOT be added without that agreement.
- A new dependency or configuration change MUST have a concrete justification.
- Balance values MUST live in one validated server configuration.

## Development Workflow and Quality Gates

- Before changing code, the contributor MUST read the responsible module, its public API, its
  tests, and the related documentation.
- Ambiguous changes to a domain, the protocol, player behavior, or scope MUST be confirmed with
  the project owner first.
- The smallest adequate test suite MUST pass. Cross-cutting changes MUST pass `npm run check`, and
  changes to bundling or configuration MUST also pass `npm run build`.
- A change to a public API, structure, or workflow MUST update the related documentation.
- A milestone is complete only when tests cover its completion criterion, `npm run check` and
  `npm run build` pass, a reviewer with fresh context has compared the diff with the plan and
  confirmed problems are fixed, and the work is committed with a current progress log.

## Governance

- This constitution sets the engineering principles for specifications, plans, tasks, and
  reviews. `AGENTS.md` gives the day-to-day agent instructions and MUST stay consistent with it.
  A conflict between the two MUST be resolved by amending one of them.
- Game rules and balance are not defined here. They follow this order of precedence:
  `docs/08_execution_plan.md` section 1, then `docs/05_implementation_plan.md`, then
  `docs/06_codebase_tooling_and_ai_instructions.md`.
- An amendment MUST state what changes and why, MUST be approved by the project owner, and MUST
  update the version and amendment date below.
- Versioning is semantic: MAJOR for removing or redefining a principle, MINOR for adding a
  principle or section or materially expanding guidance, PATCH for wording and clarifications.
- Every plan and review MUST check compliance with these principles. A deviation MUST be written
  down with its justification and approved by the project owner.

**Version**: 1.0.0 | **Ratified**: 2026-12-25 | **Last Amended**: 2026-12-25
