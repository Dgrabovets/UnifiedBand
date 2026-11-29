import { expect, test } from 'claude-code/testing'

import { callOf } from '../hooks/band/metrics'

test('callOf finds calls of exactly that name, whatever characters it holds', () => {
  expect(callOf('$x').test('const y = $x (1)')).toBe(true)
  expect(callOf('x').test('ax(1)')).toBe(false)
  expect(callOf('a.b').test('a.b(1)')).toBe(true)
  expect(callOf('a.b').test('axb(1)')).toBe(false)
})
