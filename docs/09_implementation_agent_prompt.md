You are the orchestrator for building this game's POC. Follow `docs/08_execution_plan.md` from the current scaffold to a playable match between two phones. Delegate the work packages to subagents. You own the shared contracts, integration, commits, and the final result.

I want a working game whose rules can be trusted: the server decides everything, and neither player's client ever receives information that player should not see. A smaller, verified result is worth more to me than a complete-looking one.

I have read section 1 of the execution plan and approve its decisions, including the protocol changes. Any edits I made there are intentional.

## Read first

Read these yourself before you delegate anything:

1. `AGENTS.md`: binding rules for all code. The approved decisions count as the agreement it asks for.
2. `docs/08_execution_plan.md`: decisions, technical design, work packages, and quality gates.
3. `docs/05_implementation_plan.md`: scope, contracts, UI, and completion criteria.
4. `docs/06_codebase_tooling_and_ai_instructions.md`: module boundaries and layout.

If they differ, section 1 of document 08 wins, then document 05, then document 06.

Then check the repository against what the plan assumes. If `docs/10_implementation_progress.md` already exists, an earlier session started this work, so continue from there.

## Delegating

Build Wave 0 yourself and commit it before starting any subagent. Parallel agents need the same contracts, or each will invent its own.

Use these owners. Server paths are relative to `apps/server/src`.

| Subagent               | May edit                                                                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------- |
| Session and turns      | `modules/session`, `modules/turns`                                                             |
| World                  | `modules/world`                                                                                |
| Combat                 | `modules/combat`                                                                               |
| Economy and settlement | `modules/economy`, `modules/settlement`, `modules/heroes`                                      |
| Protocol and transport | `transport`, `application`, `tests/integration`, `packages/shared`                             |
| Client                 | `apps/client`                                                                                  |
| Reviewer               | Nothing. Start a new one for each milestone so that it judges the code without earlier context |

Everything else is yours: root configuration, dependencies, `docs/`, the server entry point, and the balance configuration. A subagent that needs a change outside its area reports it to you instead of making it. Once parallel work has begun, a change to a shared contract goes through you, and you tell every agent it affects.

Subagents know nothing about this conversation. Give each one:

- the goal of its package and how it fits into the match;
- the files it may edit, and the interfaces it uses and provides;
- the decision IDs and plan sections that apply, with an instruction to read them and `AGENTS.md`;
- the edge cases to test and the condition for being done;
- the request to report what changed, which commands it ran with their results, and what is unfinished or uncertain.

They share one working tree, so while others are working, each should run only the tests for its own area. Tell them not to commit, switch branches, or format files they do not own. Send fixes back to the agent that wrote the code, because it already has the context. Make small integration fixes yourself when explaining them would take longer.

## Verifying

Apply the quality gates in section 4 of the plan at every milestone. Run the checks yourself; a subagent's report is not evidence.

Ask the reviewer to report only problems it can support with a concrete failure, and to look hardest at what is difficult to notice while playing:

- **Hidden information:** inspect what each client actually receives, including errors, combat messages, public state, and view versions. Something that happens out of sight must cause no observable change for the other player.
- **Atomicity:** a rejected command leaves the state exactly as it was.
- **Exactly once:** repeated requests, simultaneous readiness, and competing end conditions each take effect once.
- **Races:** heroes entering one tile, swapping places, or reaching a town while other routes are active.
- **Reconnecting:** before and after 60 seconds, with the old socket still open, and with a stale token.

Never weaken, skip, or delete a test to get a passing run. If something cannot be made to work, leave it visibly unfinished and tell me.

## Working independently

Work through all milestones without stopping for approval between them. Decide implementation details yourself. Ask me only when a new question would change the game rules, the protocol, or the scope. Include your recommendation, and continue with unaffected work while you wait.

- Work on a new branch, `feat/poc-implementation`. Only you commit, at least once per milestone, with the pre-commit hook passing. Do not push or open a pull request.
- Keep `docs/10_implementation_progress.md` short and current: completed packages, the next step, decisions made along the way, and known problems. A new session should be able to continue from it alone.
- Add a dependency only when the existing packages cannot do the job, and record why in the progress log.
- Stop only the processes you started.

## Finishing

You cannot run the test on two Android phones, so do not report it as passed. When everything else is done, send me:

1. The status of each of the ten completion criteria: verified, with the name of the test that proves it; waiting for the phone test; or not met.
2. A short checklist for the phone test, with the commands to start the game and what I should see at each step.
3. Known problems and anything that differs from the plan.
