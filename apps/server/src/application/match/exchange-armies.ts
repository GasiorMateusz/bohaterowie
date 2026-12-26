import type { ArmyEndpoint, Hero, OwnTown, PlayerId } from '@heroes/shared'
import { accept, reject, type Result } from '../../kernel/index.js'
import { exchange, type ExchangeSide } from '../../modules/heroes/index.js'
import { distance } from '../../modules/world/index.js'
import type { GameState } from './game-state.js'
import type { MatchCommand, MatchRules } from './match-types.js'
import { lockedHeroIds, lockedTownIds } from '../battle/index.js'
import { checkTurnIsOpen, ownHero, ownTown } from './ownership.js'
import { updateHero, updateTown } from './state-access.js'

type Participant =
  { kind: 'hero'; hero: Hero } | { kind: 'town'; town: OwnTown }

export function exchangeArmies(
  state: GameState,
  playerId: PlayerId,
  command: Extract<MatchCommand, { type: 'army.exchange' }>,
  { balance }: MatchRules,
): Result<GameState> {
  const source = findParticipant(state, playerId, command.source)
  if (!source.ok) return source
  const target = findParticipant(state, playerId, command.target)
  if (!target.ok) return target
  const turn = checkTurnIsOpen(state, playerId)
  if (!turn.ok) return turn
  if (isInBattle(state, source.value) || isInBattle(state, target.value)) {
    return reject('ILLEGAL_ACTION', 'An army in a battle cannot be exchanged')
  }
  const meeting = checkMeeting(source.value, target.value)
  if (!meeting.ok) return meeting

  const result = exchange(
    sideOf(source.value),
    sideOf(target.value),
    command,
    balance.inventoryLimit,
  )
  if (!result.ok) return result
  return accept(
    updateParticipant(
      updateParticipant(state, source.value, result.value.source),
      target.value,
      result.value.target,
    ),
  )
}

function findParticipant(
  state: GameState,
  playerId: PlayerId,
  endpoint: ArmyEndpoint,
): Result<Participant> {
  if (endpoint.kind === 'hero') {
    const hero = ownHero(state, playerId, endpoint.heroId)
    return hero.ok ? accept({ kind: 'hero', hero: hero.value }) : hero
  }
  const town = ownTown(state, playerId, endpoint.townId)
  return town.ok ? accept({ kind: 'town', town: town.value }) : town
}

/** Two heroes on adjacent tiles, or a hero on the tile of its town. */
function checkMeeting(source: Participant, target: Participant): Result<null> {
  const participants = [source, target]
  const heroes = participants.flatMap((side) =>
    side.kind === 'hero' ? [side.hero] : [],
  )
  if (heroes.length === 0 || heroes[0]?.id === heroes[1]?.id) {
    return reject('ILLEGAL_ACTION', 'An exchange needs two different sides')
  }
  if (heroes.some(({ activePath }) => activePath !== null)) {
    return reject('ILLEGAL_ACTION', 'A hero on its way cannot exchange')
  }
  const [first, second] = participants.map((side) =>
    side.kind === 'hero' ? side.hero.position : side.town.position,
  )
  const reach = heroes.length === 2 ? 1 : 0
  if (!first || !second || distance(first, second) !== reach) {
    return reject('ILLEGAL_ACTION', 'The two sides do not meet')
  }
  return accept(null)
}

function sideOf(participant: Participant): ExchangeSide {
  return participant.kind === 'hero'
    ? participant.hero
    : { army: participant.town.garrison, inventory: null }
}

function updateParticipant(
  state: GameState,
  participant: Participant,
  { army, inventory }: ExchangeSide,
): GameState {
  return participant.kind === 'hero'
    ? updateHero(state, {
        ...participant.hero,
        army,
        inventory: inventory ?? participant.hero.inventory,
      })
    : updateTown(state, { ...participant.town, garrison: army })
}

function isInBattle(state: GameState, side: Participant): boolean {
  return side.kind === 'hero'
    ? lockedHeroIds(state).has(side.hero.id)
    : lockedTownIds(state).has(side.town.id)
}
