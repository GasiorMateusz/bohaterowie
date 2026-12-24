# Agent Instructions

## Purpose and Context

This is a mobile multiplayer game POC. The repository is an npm monorepo with a Node.js/TypeScript application (Express + Colyseus), a TypeScript/Vite/Phaser client, and the `packages/shared` workspace. The server is authoritative; match state is kept in RAM. Before changing game rules, check the documents in `docs/`. If they differ, this order applies:

1. `docs/08_execution_plan.md`, section 1: approved decisions and balance values.
2. `docs/05_implementation_plan.md`: scope, contracts, UI, and completion criteria.
3. `docs/06_codebase_tooling_and_ai_instructions.md`: code structure and tooling.

## Architecture

- Keep the modular monolith. Server modules correspond to domains; do not create microservices or separate domain workspaces without a requirement.
- Each module has one cohesive responsibility and a public `index.ts` entry point. Do not import another module's private files.
- Call other domains through their public APIs/use cases. Use domain events selectively; do not add a global event bus without a need.
- Game rules and the domain model belong on the server. Do not move authoritative logic to the client or `packages/shared`.
- `packages/shared` contains contracts, DTOs, and protocol types. A contract change requires consistent updates to the client, server, and tests.
- The domain must not depend on Express, Colyseus, Phaser, the DOM, or I/O. Colyseus Schema is a transport format; map the filtered player view to it through an adapter.
- Phaser scenes are a thin shell. Separate rendering/input, view state, and the network adapter.
- Never expose hidden opponent data to the client, including through errors, caches, or synchronized state.

## Single Responsibility

- Each file, module, or function should have one cohesive responsibility and one primary reason to change.
- Do not apply arbitrary line limits. Split code when it combines distinct rules, roles, or independent reasons to change.
- Create layers (`domain`, `application`, adapters/infrastructure) only when they solve a real problem. Avoid empty directories, global `utils`, duplication, and circular dependencies.

## Changes

- First read the responsible module, its public API, tests, and documentation. Look for existing helpers before adding new ones.
- Implement the smallest change that meets the requirement. Do not change the POC scope, UX, protocol, reconnection behavior, or balance without confirmation.
- Ask before making an ambiguous change to a domain, protocol, player behavior, or scope.
- Do not fix unrelated issues or overwrite someone else's changes.
- Update directly related documentation when a public API, structure, or workflow changes.

## TypeScript and Style

- Use strict TypeScript; preserve types and use guards. Avoid `any` and unjustified type assertions.
- Write code, identifiers, and comments in English. Add comments only for non-obvious decisions.
- Use single quotes and no semicolons; use Prettier.
- Surface errors explicitly; avoid broad `catch` blocks, silent fallbacks, and success-shaped results.

## Testing

- Add or update a test when introducing or fixing behavior; include an important edge case.
- Test domain rules deterministically without starting Express/Colyseus. Keep unit tests next to the code and integration tests separately.
- Run the smallest adequate test suite; run `npm run check` for cross-cutting changes. Run `npm run build` when a change affects bundling or configuration.
- Do not claim validation that was not actually performed.

## Do Not Do Without Agreement

- Do not change server authority, the communication schema, Fog of War, or session storage.
- Do not add databases, accounts, external services, TLS, microservices, or heavyweight monorepo tooling.
- Do not add dependencies or change configuration without a concrete justification.
- Do not move domain game rules to the client/`shared`, or create a domain without its own responsibility.
