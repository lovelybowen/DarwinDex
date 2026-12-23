import assert from 'node:assert/strict'
import test from 'node:test'
import { editCode } from '../../apps/h5/app/_features/auth/edit-code.js'

test('code edits preserve empty positions and allow correcting a single digit', () => {
  const digits = ['1', '2', '3', '', '', '']
  assert.deepEqual(editCode(digits, 1, '9'), { next: ['1', '9', '3', '', '', ''], cursor: 3 })
  assert.deepEqual(editCode(digits, 1, ''), { next: ['1', '', '3', '', '', ''], cursor: 1 })
  assert.equal(editCode(digits, 3, 'x'), undefined)
  assert.equal(editCode(digits, 4, '123'), undefined)
})

test('a complete pasted code replaces partial input without losing leading zeroes', () => {
  const digits = ['9', '2', '', '', '', '']
  assert.deepEqual(editCode(digits, 2, '０１２-３４５'), { next: [...'012345'], cursor: -1 })
  assert.equal(editCode(digits, 0, '0123456'), undefined)
  assert.equal(editCode(digits, 0, '12x3456'), undefined)
})
