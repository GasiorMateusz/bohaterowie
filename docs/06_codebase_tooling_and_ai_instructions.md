# Stage 6 — Repository Structure, Tooling, and AI Agent Instructions

**Goal:** prepare an extensible POC scaffold that remains simple to run locally while allowing mechanics to evolve without creating monolithic files or mixing responsibilities.  
**Scope:** Node.js + TypeScript, Express, Colyseus, Vite, Phaser 3, shared contracts, tests, and AI instructions.  
**Important boundary:** this document describes code architecture and does not change gameplay rules. In case of discrepancies regarding the stack or POC scope, the Stage 5 plan takes precedence: Colyseus/WebSocket, one starting town per player, and the details agreed therein.

## 1. Architectural Decisions

### Modular monolith, not microservices

The repository is an npm monorepo. The client, server, and contracts are separate workspaces, but the backend is a single server process and one application. Domains are modules in the code, not separate services or separate npm packages.

This setup limits the POC's operational cost while allowing domains to be developed and tested independently. Creating a separate package or process makes sense only when a concrete need arises (for example, independent versioning, sharing outside the repository, or independent deployment).

### Responsibilities and dependencies

- **The server domain** is the sole source of truth for game rules. Its pure functions do not import Express, Colyseus, Phaser, or client code.
- **Domain modules** group gameplay responsibilities. Each module exposes a small public API; consumers do not import its private files.
- **Application/use cases** coordinate a single action, such as approving a route or recruiting. Rules and invariants belong to the domain, while transport is an adapter.
- **Express and Colyseus** are input/output adapters. The adapter maps requests to use cases and domain results to an HTTP response or network state.
- **Colyseus state/schema** is a synchronization format, not the internal domain model. A separate mapper creates a filtered player view; the full state and hidden information do not reach the client.
- **The client** is divided by gameplay functions. Phaser performs rendering and input handling; the network adapter delivers the confirmed view. The client may locally preview a route but does not approve game rules or state.
- **`packages/shared`** contains the public protocol: commands, events, DTOs, and shared types. It contains no server-domain implementation.
- Modules invoke one another through explicit APIs/use cases. Add domain events only for reactions that should genuinely be independent; do not introduce a global event bus at the outset.
- Dependencies are acyclic. Shared types must not become a catch-all for arbitrary code.

### Preliminary server domain boundaries

| Module       | Responsibility                                                                       |
| ------------ | ------------------------------------------------------------------------------------ |
| `session`    | lobby, player places, match lifecycle, and session resume                            |
| `turns`      | readiness, day/turn/week transitions and resulting domain calls                      |
| `world`      | map generation, paths, step-by-step movement, map objects, and visibility/Fog of War |
| `heroes`     | heroes, their armies, and inventory                                                  |
| `settlement` | town, garrison, recruitment, and hero buyback                                        |
| `economy`    | resources, growth, and cost rules                                                    |
| `combat`     | auto-resolve and combat results                                                      |

These are initial boundaries, not a requirement to create seven elaborate frameworks. Small areas may be split later when they gain their own rules, APIs, and tests. If a function touches several domains, coordinate it through a use case or the owning module via a public API; do not copy rules between modules.

## 2. Proposed directory tree

```text
.
├── AGENTS.md
├── package.json
├── package-lock.json
├── tsconfig.base.json
├── eslint.config.mjs
├── .gitattributes
├── .editorconfig
├── .prettierrc.json
├── .prettierignore
├── .gitignore
├── .env.example
├── apps/
│   ├── server/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts                 # composition root / process start
│   │       ├── config/                  # env, port, host; validate at startup
│   │       ├── transport/
│   │       │   ├── http/                # Express, REST, host status, static files
│   │       │   └── colyseus/            # Room, Schema, filtering and state mapping
│   │       ├── modules/
│   │       │   ├── session/
│   │       │   ├── turns/
│   │       │   ├── world/
│   │       │   ├── heroes/
│   │       │   ├── settlement/
│   │       │   ├── economy/
│   │       │   └── combat/
│   │       └── tests/
│   │           └── integration/         # module/transport integration tests
│   └── client/
│       ├── package.json
│       ├── index.html
│       ├── vite.config.ts
│       ├── tsconfig.json
│       └── src/
│           ├── main.ts                  # client composition root
│           ├── app/                     # bootstrap, scenes and Phaser lifecycle
│           ├── features/
│           │   ├── lobby/
│           │   ├── map/
│           │   ├── heroes/
│           │   ├── settlement/
│           │   └── battle/
│           ├── network/                 # Colyseus client, reconnect, view mapping
│           └── ui/                      # shared HTML/CSS elements
├── packages/
│   └── shared/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts                 # public contract exports
│           └── protocol/
│               ├── common/
│               ├── client-to-server/
│               └── server-to-client/
├── docs/
│   ├── 02_functional_requirements.md
│   ├── 03_system_architecture.md
│   ├── 05_implementation_plan.md
│   └── 06_codebase_tooling_and_ai_instructions.md
└── tools/
    └── scripts/                         # helper scripts, e.g. LAN diagnostics
```

Inside a domain module, directories are created as needed rather than from a mandatory template. Example:

```text
world/
├── index.ts                             # the module's only public entry point
├── domain/                              # invariants and domain types shared across use cases
├── features/
│   ├── generate-map/
│   │   ├── generate-map.ts
│   │   └── generate-map.test.ts
│   ├── calculate-path/
│   └── move-hero/
└── infrastructure/                      # only when an adapter/repository is needed
```

Not every module needs `domain/`, `application/`, and `infrastructure/`. A single use case can remain in one small file; extract shared rules when they have more than one real consumer. Do not impose an arbitrary line limit. Split a file when it mixes separate responsibilities or has several independent reasons to change.

## 3. Module and Context Boundary Rules

1. A module's public API is exported through `index.ts`; implementation remains private.
2. Imports from another domain go through its public API, never through a path such as `modules/world/features/...`.
3. `transport/` knows use-case APIs, but the domain does not know transport.
4. A use case may coordinate multiple domains through their APIs. It does not import another domain's private models or repositories.
5. The internal match state is not a type from `packages/shared` or a Colyseus Schema object.
6. Contracts in `shared` are a versioned communication interface, not a shared location for logic.
7. When adding a domain, justify its own responsibility, rules, and public API. Do not create a module merely to move a file.
8. Initially enforce boundaries through directory structure, public exports, ESLint, and review. Add an architecture/dependency graph test when the number of modules makes it worth maintaining.

## 4. Tooling and Dependencies

### Workspaces

Use npm workspaces and one `package-lock.json` in the root directory. The initial workspaces are only:

- `apps/server` — Node.js server;
- `apps/client` — Vite/Phaser client;
- `packages/shared` — TypeScript contracts.

Domain modules are directories inside the application, not separate npm packages. `packages/shared` can be imported as TypeScript through a workspace: Vite and `tsx` support its sources during development. If the production build configuration requires it, explicitly document how to compile the package; do not introduce implicit imports of the generated `dist`.

### Dependencies

| Scope             | Packages                                                                          |
| ----------------- | --------------------------------------------------------------------------------- |
| Server runtime    | `express`, `colyseus`, `@colyseus/schema`                                         |
| Client runtime    | `phaser`                                                                          |
| Development/build | `typescript`, `tsx`, `vite`, `concurrently`                                       |
| Code quality      | `eslint`, `@eslint/js`, `typescript-eslint`, `eslint-config-prettier`, `prettier` |
| Tests             | `vitest`                                                                          |
| Types             | `@types/node`, `@types/express` (in the appropriate workspace)                    |
| Pre-commit hooks  | `husky`, `lint-staged`                                                            |

This is the minimal starting set, not an invitation to add helper libraries. Before adding a dependency, check whether existing code or the platform already solves the problem. Choose package versions according to the currently supported Node.js LTS and the documentation for the Colyseus version used.

### npm Scripts

Example script contract in the root `package.json`:

| Script                 | Responsibility                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------- |
| `npm run dev:lan`      | Runs the server and Vite in parallel; Vite listens on `0.0.0.0` so LAN phones can open the client. |
| `npm run build`        | Builds the Vite client and performs the required workspace build steps.                            |
| `npm start`            | Starts the server after the build; Express serves the client's production directory.               |
| `npm run lint`         | Runs ESLint on source code.                                                                        |
| `npm run format`       | Formats files with Prettier.                                                                       |
| `npm run format:check` | Checks formatting without modifying files.                                                         |
| `npm run typecheck`    | Runs `tsc --noEmit` for the applications and shared package.                                       |
| `npm test`             | Runs Vitest tests across all workspaces that have a `test` script.                                 |
| `npm run check`        | Runs format check, lint, typecheck, and tests; build remains a separate command.                   |

Maintain analogous local `dev`, `build`, `typecheck`, and `test` scripts in the workspaces so that the root coordinates existing tasks rather than duplicating their implementation.

Example root scripts (workspace names are illustrative):

```json
{
  "workspaces": ["apps/*", "packages/*"],
  "scripts": {
    "dev:server": "npm run dev --workspace=@heroes/server",
    "dev:client": "npm run dev --workspace=@heroes/client",
    "dev:lan": "concurrently -k \"npm run dev:server\" \"npm run dev:client\"",
    "build": "npm run build --workspaces --if-present",
    "start": "npm run start --workspace=@heroes/server",
    "lint": "eslint apps packages",
    "format": "prettier --write .",
    "format:check": "prettier --check .",
    "typecheck": "npm run typecheck --workspaces --if-present",
    "test": "npm run test --workspaces --if-present",
    "check": "npm run format:check && npm run lint && npm run typecheck && npm test"
  }
}
```

In `apps/client/package.json`, the `dev` script runs `vite --host 0.0.0.0`; the server workspace starts Express and Colyseus on the configured port. `concurrently -k` terminates both processes if one of them exits.

**LAN/dev:**

- Default server port: `3000`; Vite: `5173`. Ports and host are configurable through the environment.
- A single HTTP server process exposes Express and the Colyseus endpoint; the client connects through the same host.
- The Vite dev server is accessible over LAN and proxies REST and WebSocket traffic to Express/Colyseus (`ws: true` for the WebSocket path).
- The server/host page displays detected IPv4 addresses for the laptop instead of silently selecting an uncertain address when multiple interfaces are available. The backend address can be explicitly overridden through an environment variable.
- Do not hard-code the laptop's private address in the client configuration. In development, the client may use `window.location.hostname` and the proxy path; pass local settings through env.
- `.env.example` contains only non-secret examples; local `.env` is ignored by Git. A missing or invalid value required at startup must produce a clear error, not a silent fallback.

### Node.js

Use the currently supported LTS release. In `package.json`, declare the minimum supported major in `engines.node` and update this value when the LTS changes; do not pin an exact patch version in the repository. npm shipped with the selected Node.js version is required.

## 5. TypeScript, Linting, Formatting, and Tests

### TypeScript

Shared settings in `tsconfig.base.json`:

- `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`;
- `noImplicitOverride: true`, `useUnknownInCatchVariables: true`;
- `forceConsistentCasingInFileNames: true`;
- type checking without silently skipping errors.

Example base settings excerpt:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "exactOptionalPropertyTypes": true,
    "noImplicitOverride": true,
    "useUnknownInCatchVariables": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true
  }
}
```

Workspace configurations extend this file and set `module`, `moduleResolution`, `lib`, `types`, `rootDir`/`outDir`, and `noEmit` appropriately for the environment. Do not use one module configuration shared by Node and the browser.

Environment-dependent configuration:

- **server:** ESM (`"type": "module"`), `module`/`moduleResolution` compatible with Node.js (`NodeNext`);
- **client:** `moduleResolution: "Bundler"`, browser types, bundling through Vite;
- **shared:** types and platform-neutral code only; do not add dependencies on DOM, Phaser, or Node.

Initially, use a separate `tsconfig.json` for each workspace and a shared base file. Project references/incremental builds may be added when build time or type boundaries justify the extra configuration.

### ESLint and Prettier

- ESLint with flat config (`eslint.config.mjs`), TypeScript rules, and no duplicate Prettier formatting rules.
- `eslint-config-prettier` disables conflicts; Prettier is the only formatter.
- Conventions: identifiers/code in English, single quotes, no semicolons, and LF line endings.
- `.gitattributes`, `.editorconfig`, and Prettier all enforce LF so line endings stay consistent across operating systems.
- Domain/feature and file names should clearly describe responsibility; the module's public entry point is named `index.ts`.
- Add ESLint rules that block private-path imports between domains (`no-restricted-imports` matched to the actual tree). An exception requires justification and must not become a shortcut for bypassing the public API.
- Husky + lint-staged run ESLint and Prettier only on staged files before commit. `npm run check` also verifies formatting without changing files; the hook does not replace CI.

Example `.prettierrc.json`:

```json
{
  "singleQuote": true,
  "semi": false,
  "endOfLine": "lf"
}
```

The ESLint flat config should compose recommended JavaScript and TypeScript rules, ignore `node_modules`/`dist`, apply `eslint-config-prettier` last, and include `no-restricted-imports` matched to the private paths of real modules. Verify the boundary-rule configuration against imports within the module itself and imports into another domain so it does not block valid code.

### Tests

- Vitest for pure domain rules and use cases, especially movement/pathfinding, route interruption, Fog of War, economy, combat, and match-end conditions.
- Keep unit tests close to the implementation (`*.test.ts`). Place integration tests separately under `apps/server/src/tests/integration/`.
- Inject external dependencies (Colyseus, clock, RNG, repository) at the boundary; domain rules should be deterministic and testable without the network.
- Add a test for a new rule or fixed bug. A contract change requires checking both sides of the communication.
- Add WebSocket integration tests once the core use cases and room contract are ready. The UI test does not need a separate runner in the first iteration; manual E2E on two phones remains the POC criterion.

## 6. AI Agent Instructions — Ready-to-use `AGENTS.md`

The following block can be pasted as the `AGENTS.md` file in the repository root.

```md
# Agent Instructions

## Goal and Context

This is a mobile multiplayer game POC. The repository is an npm monorepo with a Node.js/TypeScript application (Express + Colyseus), a TypeScript/Vite/Phaser client, and the `packages/shared` workspace. The server is authoritative; match state is in RAM. Before changing gameplay rules, review the current requirements documents and implementation plan.

## Architecture

- Preserve the modular monolith. Server modules correspond to domains; do not create microservices or separate domain workspaces without a requirement.
- Each module has one coherent responsibility and a public entry point named `index.ts`. Do not import private files from another module.
- Invoke other domains through their public APIs/use cases. Use domain events only when reactions are genuinely independent; do not add a global event bus without need.
- Game rules and the domain model belong to the server. Do not move authoritative logic into the client or `packages/shared`.
- `packages/shared` contains only stable contracts, DTOs, and protocol types. A contract change requires coordinated updates to the client, server, and tests.
- Do not make the domain depend on Express, Colyseus, Phaser, DOM, or I/O. Colyseus Schema is a transport format; map it through an adapter to the filtered player view.
- Organize the client by features. Phaser scenes are a thin shell; separate rendering/input, view state, and the network adapter.
- Do not expose hidden opponent data to the client, including through errors, logs sent to the client, cache, or synchronized state.

## Single Responsibility Principle

- One file, module, or function should have one coherent responsibility and one primary reason to change.
- Do not impose arbitrary line limits. Split code when it combines separate rules, roles, or independent reasons to change; do not split solely for the number of files.
- Create layers (`domain`, `application`, adapters/infrastructure) only when they solve a real problem. Do not add empty directories or generic frameworks.
- Avoid unjustified abstractions, global `utils`, duplicated rules, and cyclic dependencies.

## Changes and Decisions

- First read the responsible module, its public API, tests, and related documents. Search for existing helpers and patterns before adding new ones.
- Implement the smallest change that satisfies the requirement. Do not change POC scope, UX, protocol, resume rules, or balance without confirmation.
- If a decision has limited impact and clearly follows from existing rules, use a simple variant. Ask before ambiguously changing domains, the protocol, player behavior, or scope.
- Do not fix unrelated issues or overwrite another person's changes.
- Update directly related documentation if the public API, structure, or workflow changes.

## TypeScript and Style

- Strict TypeScript; preserve types and use guards. Do not bypass types with `any` or unjustified casts.
- Code, identifiers, and comments in English. Add a comment only when it explains a non-obvious decision.
- Single quotes, no semicolons; run the formatter instead of manually fighting formatting.
- Surface errors explicitly: do not hide them through broad `catch`, silent fallbacks, or success-like outcomes.

## Testing and Validation

- Add or change a test when introducing or fixing behavior; test the result and an important edge case.
- Test domain rules deterministically without starting Express/Colyseus. Keep unit tests next to code and integration tests separately.
- After a change, run the smallest adequate set, then `npm run check` for cross-cutting changes. Run `npm run build` when the change affects bundling or configuration.
- Do not claim validation that was not actually performed. Explicitly report failures and environment limitations.

## Do Not Do Without Agreement

- Do not change server authority, communication schema, Fog of War rules, or session storage.
- Do not add a database, accounts, external services, TLS, microservices, or heavy monorepo tooling to the POC.
- Do not add dependencies or change tool configuration without concrete justification.
- Do not move game-domain rules into the client or `shared`.
- Do not create a new module unless it has its own responsibility and rules.
```

## 7. Research and rationale

- Martin Fowler, [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html): starting with a monolith reduces operational cost and enables domain boundaries to be understood before deployment is split.
- Martin Fowler, [Linking Modular Architecture to Development Teams](https://martinfowler.com/articles/linking-modular-arch.html): modularity and domain-boundary controls support limiting the context needed for changes.
- npm, [Workspaces](https://docs.npmjs.com/cli/v10/using-npm/workspaces/): npm workspaces link local packages in a single repository and provide a shared installation workflow.
- TypeScript, [Project References](https://www.typescriptlang.org/docs/handbook/project-references.html): project references help formalize layers and speed incremental builds; for a small POC, add them only when a real need arises.

Conclusion for this project: **a domain-first modular monolith, feature-first code organization, explicit public APIs, adapters at I/O boundaries, and strict separation of protocol from the domain model**. This provides small, context-bounded areas of work without the cost of prematurely splitting the repository into many packages and services.
