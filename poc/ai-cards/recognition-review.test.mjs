import { test } from 'node:test'
import assert from 'node:assert/strict'
import { evidencePrompt, retestPrompt } from './recognition-prompt.mjs'
import { trialCatalog, reviewRecognition } from './recognition-review.mjs'

const example = {
  status: 'identified',
  scientificName: 'Ardea herodias',
  subject: '水边的一只鸟',
  alternative: 'Ardea cinerea',
  distinction: '大腿羽毛呈栗色',
  visibility: 'clear',
  evidence: '腿部上方有栗色羽毛',
  uncertainty: '无',
  occlusions: '无',
  featuresZh: '蓝灰色羽毛',
  featuresEn: 'blue-grey plumage',
  guideZh: '它站在岸边，蓝灰色的羽毛清晰可见。',
  guideEn: 'It stands by the shore with its blue-grey plumage in view.',
  composition: 'preserve',
}
const check = (change, catalog) => reviewRecognition({ ...example, ...change }, catalog)

test('V4 has identical base instructions and no labels or raw coordinates', () => {
  const hash = '9'.repeat(64)
  const base = retestPrompt('22', hash, 'FR', 'none')
  const matched = retestPrompt('22', hash, 'FR', 'matched')
  assert.equal(matched.prompt.replace('Coarse capture region: France.\n', ''), base.prompt)
  assert.deepEqual(evidencePrompt(hash, { source: 'exif', regionCode: 'US', address: 'secret' }), base)
  assert.doesNotMatch(matched.prompt, /Egretta|Ardea|Platalea|22|secret/)
  assert.throws(() => retestPrompt('22', hash, 'US', 'matched'))
  assert.throws(() => retestPrompt('52', hash, 'US', 'matched'))
})

test('catalog supplies both names, aliases require a unique and open match', () => {
  assert.equal(check({ subject: '苍鹭' }).display.subject, '大蓝鹭')
  assert.equal(check({ scientificName: ' ardea  HERODIAS ' }).display.subjectEn, 'Great Blue Heron')
  assert.equal(
    check({ scientificName: 'Canis lupus familiaris' }).display.scientificName,
    'Canis familiaris',
  )
  assert.equal(check({ scientificName: 'Canis lupus' }).status, 'unlisted')
  assert.equal(
    check(
      {},
      trialCatalog.map((e) => ({ ...e, open: false })),
    ).status,
    'paused',
  )
  assert.equal(check({}, [...trialCatalog, ...trialCatalog]).reason, 'ambiguous_name')
})

test('the fish trial resolves the older name but keeps unrelated species distinct', () => {
  const fish = { scientificName: 'Tilapia mariae', alternative: 'Oreochromis niloticus' }
  assert.equal(check(fish).display.scientificName, 'Pelmatolapia mariae')
  assert.equal(check({ ...fish, alternative: 'Pelmatolapia mariae' }).reason, 'same_alternative')
  assert.equal(check({ ...fish, scientificName: 'Lepomis microlophus' }).display, null)
  assert.equal(
    check({ scientificName: 'Oncorhynchus mykiss', alternative: 'Salmo trutta' }).display.subject,
    '虹鳟',
  )
})

test('incomplete and uncertain identifications cannot emit a guide or composition', () => {
  for (const patch of [
    { visibility: 'unclear' },
    { visibility: 'hidden' },
    { distinction: '无法区分' },
    { alternative: 'Ardea herodias' },
    { alternative: '无' },
    { evidence: '' },
    ...['not_real', 'not_animal', 'ambiguous_subject', 'insufficient_evidence'].map((status) => ({
      status,
    })),
  ]) {
    const d = check(patch)
    assert.equal(d.display, null)
    assert.equal(d.composition, null)
  }
  assert.equal(reviewRecognition(null).status, 'technical_failure')
})

test('suppress both languages together if either guide is unsuitable', () => {
  assert.equal(check({}).reason, 'ok')
  for (const patch of [
    { guideZh: '画出这只水鸟。' },
    { guideEn: 'May this bird bring peace.' },
    { guideZh: '它在法国的水边。' },
    { guideZh: '它是一只苍鹭。' },
    { guideZh: '它静静地站在岸边。它静静地站在岸边。' },
    { guideZh: '它站在 shallow water 中。' },
    { guideEn: '' },
  ]) {
    const d = check(patch)
    assert.equal(d.reason, 'feature_fallback')
    assert.match(d.display.guideZh, /蓝灰色羽毛/)
    assert.match(d.display.guideEn, /blue-grey plumage/)
  }
  assert.equal(check({ featuresEn: 'draw this bird' }).display, null)
  assert.equal(check({ featuresZh: '灰色 plumage' }).display, null)
  assert.equal(check({ featuresZh: '佛罗里达州' }).display, null)
  assert.equal(check({ composition: 'draw a tree' }).display, null)
})

test('occlusion of one part does not invalidate evidence on another', () => {
  const occlusions = '双足浸在泥水中'
  assert.equal(check({ occlusions, featuresZh: '黄色脚趾' }).reason, 'occluded_trait')
  assert.equal(check({ occlusions, distinction: '脚趾为暖黄色' }).reason, 'occluded_trait')
  assert.equal(check({ occlusions, distinction: '头顶有黑色细纹' }).status, 'identified')
  assert.equal(check({ uncertainty: '主体比例很小，距离较远' }).reason, 'distant_details')
  assert.equal(check({ evidence: 'yellow feet visible in the reflection' }).reason, 'indirect_evidence')
})

test('flag ambiguous contrasts and fine features behind packaging', () => {
  assert.equal(check({ distinction: '两者的羽色存在差异' }).reason, 'unspecified_difference')
  assert.equal(
    check({ occlusions: 'plastic film', distinction: 'two pairs of barbels' }).reason,
    'obscured_detail',
  )
  assert.equal(check({ occlusions: '尾羽被遮挡' }).status, 'identified')
})
