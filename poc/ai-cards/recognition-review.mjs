// Pilot catalog fixture, independent of photo labels. Never provided to the model.
// Include known distractors too: the catalog cannot establish what is in a photo.
export const trialCatalog = [
  ['Felis catus', '家猫', 'Domestic Cat'],
  ['Canis familiaris', '家犬', 'Domestic Dog', ['Canis lupus familiaris']],
  ['Passer montanus', '树麻雀', 'Eurasian Tree Sparrow'],
  ['Cyprinus carpio', '鲤鱼', 'Common Carp'],
  ['Pelmatolapia mariae', '点非鲫', 'Spotted Tilapia', ['Tilapia mariae']],
  ['Oreochromis niloticus', '尼罗罗非鱼', 'Nile Tilapia'],
  ['Oncorhynchus mykiss', '虹鳟', 'Rainbow Trout'],
  ['Salmo trutta', '褐鳟', 'Brown Trout'],
  ['Egretta thula', '雪鹭', 'Snowy Egret'],
  ['Egretta garzetta', '小白鹭', 'Little Egret'],
  ['Ardea herodias', '大蓝鹭', 'Great Blue Heron'],
  ['Ardea cinerea', '苍鹭', 'Grey Heron'],
  ['Platalea minor', '黑脸琵鹭', 'Black-faced Spoonbill'],
  ['Platalea leucorodia', '白琵鹭', 'Eurasian Spoonbill'],
].map(([scientificName, zh, en, aliases = []]) => ({ scientificName, zh, en, aliases, open: true }))

const clean = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '')
const key = (value) => clean(value).toLowerCase()
function matches(catalog, name) {
  const target = key(name)
  return target
    ? catalog.filter((entry) => [entry.scientificName, ...entry.aliases].some((n) => key(n) === target))
    : []
}
// Older pilot runs predate the evidence schema. Check their full names and explicit aliases only.
export function matchesOpenSpecies(name, expected, catalog = trialCatalog) {
  const entries = matches(catalog, name)
  return entries.length === 1 && entries[0].open && entries[0].scientificName === expected
}
const unsafe =
  /绘制|描绘|画出|勾勒|作画|拍摄|镜头|构图|渲染|突出|祝福|愿这|愿它|祝你|带给|重拍|\b(draw|paint|depict|sketch|illustrate|render|emphasize|capture|retake|may this|wish|let us)\b|[<>]|https?:/i
const place =
  /中国|广东|美国|佛罗里达|加拿大|法国|芬兰|新加坡|\b(China|Guangdong|United States|Florida|Canada|France|Finland|Singapore)\b|\d+\.\d{3,}/i
function hasName(text, catalog) {
  return catalog.some((e) =>
    [e.zh, e.en, e.scientificName, ...e.aliases].some((n) => key(text).includes(key(n))),
  )
}
function validLabels(r, catalog) {
  const zh = clean(r.featuresZh),
    en = clean(r.featuresEn)
  const both = zh + ' ' + en
  return (
    zh.length <= 50 &&
    en.length <= 130 &&
    /\p{Script=Han}/u.test(zh) &&
    !/[a-z]{2}/i.test(zh) &&
    /[a-z]/i.test(en) &&
    !/\p{Script=Han}/u.test(en) &&
    !unsafe.test(both) &&
    !place.test(both) &&
    !hasName(both, catalog)
  )
}

export function guideProblems(r, catalog = trialCatalog) {
  const zh = clean(r.guideZh),
    en = clean(r.guideEn)
  const both = zh + ' ' + en
  const issues = []
  if (unsafe.test(both)) issues.push('instruction_or_wish')
  if (place.test(both)) issues.push('location')
  if (hasName(both, catalog)) issues.push('embedded_name')
  if (
    !/^它[^。？！.!?]{2,55}。?$/u.test(zh) ||
    !/^It\b[^。？！.!?]{3,155}\.?$/u.test(en) ||
    !/\p{Script=Han}/u.test(zh.slice(1)) ||
    /[a-z]{2}/i.test(zh) ||
    /\p{Script=Han}/u.test(en) ||
    /(.{6,})\1/i.test(both)
  )
    issues.push('sentence')
  return issues
}

// Conservative text cross-checks only. A model can still invent a consistent story.
const bodyParts = [
  /足|脚|趾|爪|\b(?:feet|foot|toes?|paws?|claws?)\b/i,
  /眼|瞳|\beyes?\b/i,
  /口须|须毛|口边须|唇|嘴|喙|\b(?:barbels?|bill|beak|mouth|lips?)\b/i,
  /尾|\btail\b/i,
  /翅|翼|\bwings?\b/i,
  /鳍|\bfins?\b/i,
]
function evidenceRisk(r) {
  const limitations = [r.uncertainty, r.occlusions, r.view].map(clean).join(' ')
  const diagnostic = [r.evidence, r.distinction].map(clean).join(' ')
  if (
    /(?:存在差异|有所不同|符合相应特征|可以区分|are different|matches the species)[。.!]?$/i.test(
      clean(r.distinction),
    )
  )
    return 'unspecified_difference'
  const assertions = [r.distinction, r.featuresZh, r.featuresEn, r.guideZh, r.guideEn]
    .map(clean)
    .join(' ')
  if (
    /距离较远|稍远距离|远景|主体.{0,12}比例.{0,2}小|distant|far away|small in the frame/i.test(
      limitations,
    )
  )
    return 'distant_details'
  if (/倒影中|反射中|in (?:the )?reflection/i.test(diagnostic)) return 'indirect_evidence'
  if (
    /包裹|包装|塑料|wrapp|plastic/i.test(limitations) &&
    /口须|口边须|鳍条|触须|\b(?:barbels?|fin rays?|antennae)\b/i.test(assertions)
  )
    return 'obscured_detail'
  for (const clause of limitations.split(/[,.。；，;]/u)) {
    if (
      !/浸|遮挡|覆盖|藏|不可见|不清|看不到|挡住|hidden|covered|obscured|submerged|not visible/i.test(
        clause,
      )
    )
      continue
    if (/无遮挡|无明显遮挡|未被遮挡|not obscured/i.test(clause)) continue
    if (bodyParts.some((part) => part.test(clause) && part.test(assertions))) return 'occluded_trait'
  }
  return null
}

// Never pass the raw model object through to player text or drawing.
export function reviewRecognition(r, catalog = trialCatalog) {
  const stop = (status, reason) => ({ status, reason, display: null, composition: null })
  if (!r) return stop('technical_failure', 'no_result')
  if (r.status !== 'identified') {
    if (!['not_real', 'not_animal', 'insufficient_evidence', 'ambiguous_subject'].includes(r.status))
      return stop('technical_failure', 'unknown_status')
    return stop(r.status, 'no_identification')
  }
  const facts = [r.evidence, r.distinction, r.alternative].map(clean)
  if (
    r.visibility !== 'clear' ||
    facts.some((f) => !f || /^(无|未知|不明|无明显区别|none|unknown|n\/a|—)$/i.test(f)) ||
    /无法(区分|排除|辨认|辨别)|不足以|看不清|不可见|不能排除|cannot (distinguish|exclude)/i.test(
      clean(r.distinction),
    )
  )
    return stop('insufficient_evidence', 'missing_distinction')
  const entries = matches(catalog, r.scientificName)
  if (!entries.length) return stop('unlisted', 'no_catalog_match')
  if (entries.length !== 1) return stop('insufficient_evidence', 'ambiguous_name')
  const entry = entries[0]
  if (!entry.open) return stop('paused', 'not_open')
  const risk = evidenceRisk(r)
  if (risk) return stop('review', risk)
  if (
    matches(catalog, r.alternative).includes(entry) ||
    key(r.alternative) === key(entry.zh) ||
    key(r.alternative) === key(entry.en)
  )
    return stop('insufficient_evidence', 'same_alternative')
  if (!validLabels(r, catalog) || !['preserve', 'adjust'].includes(r.composition))
    return stop('review', 'invalid_details')
  const issues = guideProblems(r, catalog)
  const featuresZh = clean(r.featuresZh),
    featuresEn = clean(r.featuresEn)
  const guideZh = issues.length
    ? '仔细看，它的特征是' + featuresZh.replace(/[。.]$/, '') + '。'
    : clean(r.guideZh)
  const guideEn = issues.length ? 'Notice its ' + featuresEn.replace(/[.]$/, '') + '.' : clean(r.guideEn)
  return {
    status: 'identified',
    reason: issues.length ? 'feature_fallback' : 'ok',
    issues,
    composition: r.composition,
    display: {
      subject: entry.zh,
      subjectEn: entry.en,
      scientificName: entry.scientificName,
      featuresZh,
      featuresEn,
      guideZh,
      guideEn,
    },
  }
}
