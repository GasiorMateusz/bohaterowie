# Feature Specification: Game Settings in the Lobby

**Feature Branch**: `004-lobby-game-settings`

**Created**: 2026-12-26

**Status**: Draft

**Input**: User description: "this game has a map generating engine and game settings. Add a setting tab in the lobby allowing players to configure the game, turns, map size, artifacts number and other game and map parpameters"

**Changes to the approved POC**: Today every match uses one server configuration that only the project owner can change. This feature lets players choose some of those values in the lobby before a match. It changes the lobby screen and what the server and the players' devices exchange. The values in `docs/08_execution_plan.md` section 1 stay as the defaults.

## Clarifications

### Session 2026-12-26

- Q: Who may change the settings? → A: Either player; any change withdraws both players' readiness.
- Q: Which settings do players get? → A: Map and pacing values, as listed in FR-003. Unit, combat, battle and hero values stay owner-only.
- Q: Do the low and high object levels change the start zones too? → A: Yes, all zones, both start zones equally.
- Q: What do low and high mean? → A: Low never takes a zone below 1 object of a kind; high doubles every zone's count.
- Q: Which guards does guard strength change? → A: All guards, and guard rewards change in proportion.
- Q: How many object level settings are there? → A: Two: resource piles (Gold and Wood), and guarded objects (camps and neutral groups).
- Q: Can players look up the settings during a match? → A: No extra screen; in-game screens use the match's values and settings are listed only in the lobby.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Set the match length and map size (Priority: P1)

While waiting in the lobby, a player opens the Settings tab, picks the turn limit and the map size, and both players start a match that uses them.

**Why this priority**: These two values change the match the most, and they prove the whole path from the lobby to the running match.

**Independent Test**: Change both values, start a match, and check the map dimensions and the turn counter.

**Acceptance Scenarios**:

1. **Given** the lobby, **When** a player opens the Settings tab, **Then** every setting shows its current value and allowed range.
2. **Given** a turn limit of 25 and a 28 × 28 map, **When** both players are ready, **Then** the match has a 28 × 28 map and ends after turn 25.
3. **Given** nobody changes anything, **When** the match starts, **Then** it plays exactly as it does today.
4. **Given** the lobby, **When** a player switches between the lobby and settings tabs, **Then** their readiness does not change.

---

### User Story 2 - Both players agree on the same settings (Priority: P2)

Both players see the same settings at all times, and nobody starts a match with rules they have not seen.

**Why this priority**: Settings that change unnoticed would make the match unfair.

**Independent Test**: With two devices, change a value on one while the other is ready.

**Acceptance Scenarios**:

1. **Given** two players in the lobby, **When** a setting changes, **Then** both see the new value without reloading.
2. **Given** a player who is ready, **When** any setting changes, **Then** all readiness is withdrawn and both see that the settings changed.
3. **Given** a player who joins after settings were changed, **When** they open the lobby, **Then** they see the changed values and that they differ from the defaults.
4. **Given** changed settings, **When** a player chooses "Reset to defaults", **Then** every value returns to its default.

---

### User Story 3 - Configure what is on the map (Priority: P3)

Players choose how many artifacts and other objects the map holds and how blocked it is.

**Why this priority**: It adds variety, but matches are already configurable in their main dimensions without it.

**Independent Test**: Set each map value to its lowest and highest, start matches, and check object counts, guard strengths and rewards.

**Acceptance Scenarios**:

1. **Given** an artifact count of 8, **When** the map is generated, **Then** it holds exactly 8 artifacts, split equally between the neutral zones.
2. **Given** an artifact count of 0, **When** the match starts, **Then** the map holds no artifacts.
3. **Given** any allowed settings, **When** the map is generated, **Then** the existing fairness and reachability rules still hold.
4. **Given** a combination that cannot produce a valid map, **When** both players are ready, **Then** no match starts, both players are told why, and they stay in the lobby with their settings.
5. **Given** resource piles set to high, **When** the match starts, **Then** the map holds 12 Gold piles and 8 Wood piles, and both start zones have 2 of each.
6. **Given** camps and neutral groups set to low, **When** the match starts, **Then** every zone has 1 camp and 1 neutral group.
7. **Given** strong guards, **When** the match starts, **Then** every guard and every guard reward is larger than at normal, and every passage guard is still stronger than every start zone guard.

---

### User Story 4 - Configure the game rules (Priority: P4)

Players adjust how the match plays: movement, vision, week length, starting resources and income.

**Why this priority**: These tune the pace of a match and can wait until the map settings work.

**Independent Test**: Change each rule and observe it in a match.

**Acceptance Scenarios**:

1. **Given** movement set to 12, **When** a turn starts, **Then** each hero has 12 movement points.
2. **Given** changed starting resources or income, **When** the match runs, **Then** the amounts shown and granted match the settings.
3. **Given** a running match, **When** the in-game screens show a configured value, **Then** it is the value of this match, not the default.

### Edge Cases

- A setting changes at the same moment the second player presses Ready: the match must not start with settings the ready player has not seen.
- Two players change the same setting at once: the last change wins and both see it.
- A change is attempted after the match has started: it is rejected, and the match keeps its settings.
- A value outside its range or of the wrong kind arrives: it is rejected and nothing changes.
- Week length longer than the turn limit: allowed; weekly growth simply never occurs.
- A player leaves the lobby: the chosen settings stay.
- A player reconnects during a match: they get the settings of that match.
- After a match ends: the next lobby starts with the settings of the previous match.

## Requirements _(mandatory)_

### Functional Requirements

- **FR-001**: The lobby MUST have a Settings tab, usable on a phone screen, next to the current seat and readiness view.
- **FR-002**: Either player in the lobby MUST be able to change any setting; there is no host role.
- **FR-003**: Players MUST be able to set these values:

| Setting                      | Default | Allowed                |
| ---------------------------- | ------- | ---------------------- |
| Turn limit                   | 15      | 5 to 60                |
| Map size                     | 20 × 20 | 20 × 20 to 32 × 32     |
| Artifacts on the map         | 4       | 0 to 12, even numbers  |
| Obstacle share               | 30%     | the approved 25 to 35% |
| Resource piles               | normal  | low, normal, high      |
| Camps and neutral groups     | normal  | low, normal, high      |
| Guard strength               | normal  | weak, normal, strong   |
| Movement points per turn     | 8       | 4 to 20                |
| Vision radius                | 4       | 2 to 8                 |
| Turns per week               | 5       | 2 to 10                |
| Starting Gold, starting Wood | 20, 10  | 0 to 100               |
| Daily Gold, daily Wood       | 5, 2    | 0 to 20                |

Object levels, as totals on the map:

| Level            | Gold piles | Wood piles | Camps | Neutral groups |
| ---------------- | ---------- | ---------- | ----- | -------------- |
| low              | 4          | 4          | 4     | 4              |
| normal (default) | 6          | 4          | 4     | 6              |
| high             | 12         | 8          | 8     | 12             |

- **FR-004**: Every setting MUST show its current value, its default and its limits, and MUST NOT allow a value outside them.
- **FR-005**: The server MUST validate every change and reject invalid ones without changing anything. The server's settings are the only ones used for the match.
- **FR-006**: All connected players MUST see the same settings, updated as they change.
- **FR-007**: Any change MUST withdraw both players' readiness.
- **FR-008**: Settings MUST be changeable only in the lobby and MUST be fixed for the whole match.
- **FR-009**: Players MUST be able to restore all defaults in one action.
- **FR-010**: Values not changed by the players MUST come from the server configuration.
- **FR-011**: Every configured value shown or used during a match MUST be the value of that match.
- **FR-012**: Generated maps MUST keep the existing zone layout, fairness and reachability rules at every allowed setting. Both start zones MUST stay equal, and artifacts MUST NOT be placed in start zones.
- **FR-013**: If no valid map can be generated, the match MUST NOT start and both players MUST get a message that says so.
- **FR-014**: Settings MUST be kept between matches while the server runs, and return to the defaults when it restarts.
- **FR-015**: Object levels MUST apply to every zone: low leaves each zone at least one of each object it has by default and removes the rest, and high doubles each zone's default count. Both start zones MUST get the same result. Resource piles and camps with neutral groups are set separately.
- **FR-016**: Guard strength MUST scale every guard (passage, neutral group and camp) by the same factor, and MUST scale the rewards of camps and neutral groups by that factor. Resource piles and artifacts do not change.
- **FR-017**: The settings MUST be listed only in the lobby; the match needs no settings view.

### Key Entities

- **Match settings**: the values players chose for one match; each has a default, limits and a current value.
- **Lobby**: the waiting room that holds the seats, their readiness and the current match settings.
- **Server configuration**: the existing owner-controlled values that supply the defaults and everything players cannot change.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: A player can change the turn limit and map size and be ready in under 30 seconds on a phone.
- **SC-002**: A change made by one player is visible to the other within 1 second.
- **SC-003**: No match ever starts with settings that a ready player did not have on screen.
- **SC-004**: For the lowest and highest value of every setting, at least 99 of 100 map seeds produce a match that starts.
- **SC-005**: A match still starts within 2 seconds of both players being ready at every allowed setting.
- **SC-006**: With untouched settings, matches play the same as before this feature.

## Assumptions

- "Artifacts" means the items heroes pick up on the map. Which item types appear stays random.
- One Settings tab serves both game and map values, grouped under two headings.
- Unit statistics, unit costs, combat and battle rules, hero levelling, biomes, the zone layout, timing and reconnect values stay owner-only.
- Presets, saved setting profiles, a map preview and a seed input are out of scope.
- Larger maps and unusual values are supported but not balanced. Object counts do not grow automatically with the map size.
- The limits in the table are proposals to be tuned in playtests.
- Proposed guard factors, to be tuned in playtests: weak 75%, strong 150%, rounded to whole numbers, never below 1.
- On low, Wood piles and camps stay as at normal, because every zone already has only one.
- The existing single lobby with two players stays; no accounts or persistent storage are added.
- The feature depends on the zone-based map generation from feature 002.
