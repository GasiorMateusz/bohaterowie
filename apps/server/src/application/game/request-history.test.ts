import { expect, it } from 'vitest'
import { RequestHistory } from './request-history.js'

it('forgets the oldest request instead of growing without limit', () => {
  const history = new RequestHistory()
  const command = { type: 'turn.ready' } as const
  for (let index = 0; index <= 2_000; index += 1) {
    history.remember(`r${index}`, command, null)
  }
  expect(history.find('r0', command)).toBeUndefined()
  expect(history.find('r1', command)).toMatchObject({ rejection: null })
  expect(history.find('r2000', command)).toMatchObject({ rejection: null })
})
