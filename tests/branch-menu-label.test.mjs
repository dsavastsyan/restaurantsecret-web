import test from 'node:test'
import assert from 'node:assert/strict'

import { branchMenuLabel } from '../src/lib/branchMenuLabel.js'

test('a branch without KBJU shows the size of its menu', () => {
  assert.equal(branchMenuLabel({ dishesCount: 0, menuPositions: 345 }), '345 позиций в меню')
  assert.equal(branchMenuLabel({ dishesCount: 0, menuPositions: 1 }), '1 позиция в меню')
})

test('a branch with KBJU dishes and an old server answer stay as before', () => {
  assert.equal(branchMenuLabel({ dishesCount: 120, menuPositions: 400 }), '120 блюд с КБЖУ')
  assert.equal(branchMenuLabel({ dishesCount: 0 }), '0 блюд с КБЖУ')
})
