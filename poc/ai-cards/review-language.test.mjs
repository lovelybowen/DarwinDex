import { test } from 'node:test'
import assert from 'node:assert/strict'
import { observationNotes } from './review-language.mjs'

test('mixed-language notes can have different local translations in each language', () => {
  const raw = { evidence: '印刷图案 not_real' }
  const notes = observationNotes(raw, {
    zh: { [raw.evidence]: '印刷图案，非真实动物' },
    en: { [raw.evidence]: 'Printed image of an animal' },
  })
  assert.equal(notes.zh.evidence.text, '印刷图案，非真实动物')
  assert.equal(notes.en.evidence.text, 'Printed image of an animal')
})

test('diagnostic notes use only matching text and identify local translations', () => {
  const raw = Object.freeze({
    evidence: 'grey feathers',
    view: '侧面',
    pose: 'standing',
    uncertainty: 'none',
  })
  const notes = observationNotes(raw, { 'grey feathers': '灰色羽毛', 侧面: 'Side view', none: '无' })
  assert.deepEqual(notes.zh.evidence, { text: '灰色羽毛', translated: true })
  assert.deepEqual(notes.en.evidence, { text: 'grey feathers' })
  assert.deepEqual(notes.zh.view, { text: '侧面' })
  assert.deepEqual(notes.en.view, { text: 'Side view', translated: true })
  assert.deepEqual(notes.zh.pose, { unavailable: true })
  assert.equal(notes.zh.uncertainty.text, '无')
  assert.equal(raw.evidence, 'grey feathers')
})

test('untranslated or mixed observations stay out of the localized result', () => {
  const notes = observationNotes(
    { subject: 'grey bird', evidence: '黑色眉纹 plume', pose: '颈部呈S形', view: '' },
    { 'grey bird': 'gray bird' },
  )
  assert.deepEqual(notes.zh.subject, { unavailable: true })
  assert.deepEqual(notes.zh.evidence, { unavailable: true })
  assert.deepEqual(notes.en.evidence, { unavailable: true })
  assert.equal(notes.zh.pose.text, '颈部呈S形')
  assert.equal(notes.zh.view, undefined)
})
