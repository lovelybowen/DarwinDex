const $ = (id) => document.getElementById(id)
const set = (id, value) => ($(id).textContent = value)
const tr = (zh, en) => (lang ? en : zh)
const seconds = (ms) => (ms / 1000).toFixed(3) + ' s'
let lang = 0,
  current,
  stage = 'pending',
  artImage,
  mode,
  expires,
  stepTimer,
  typing,
  speech,
  seen = false,
  runStart,
  real = false,
  session = 0
const nickname = () => $('nick').value.trim() || 'Sam'
const signatureDate = '2026-12-16'
const waiting = () => stage === 'identify' || stage === 'draw'
const tier = () => Number($('tier').value)
const baseTier = () => (current.id === '09' ? 1 : 0)
const view = (level = baseTier()) =>
  displayData(current.display, lang, level, nickname(), signatureDate, current.tags)
function showFeatures(d) {
  const item = $('feature')
  item.replaceChildren(
    ...d.traits.map((value) => {
      const span = document.createElement('span')
      span.textContent = value
      return span
    }),
  )
}
function showStats(stats) {
  const names = lang
    ? ['Health', 'Power', 'Defense', 'Mobility', 'Intelligence', 'Stealth']
    : ['生命力', '力量', '防御力', '移动能力', '智力', '隐蔽能力']
  const canvas = $('chart')
  canvas.setAttribute(
    'aria-label',
    tr('六维雷达图，满分 100。', 'Radar chart, out of 100. ') +
      stats.map((v, i) => names[i] + ' (' + axes[i] + ') ' + v).join(', '),
  )
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, 360, 360)
  ctx.save()
  ctx.translate(180, 180)
  ctx.scale(1.11, 1.11)
  const point = (i, len) => [Math.sin((i * Math.PI) / 3) * len, -Math.cos((i * Math.PI) / 3) * len]
  function polygon(lengths, fill) {
    ctx.beginPath()
    lengths.forEach((len, i) => ctx.lineTo(...point(i, len)))
    ctx.closePath()
    if (fill) {
      ctx.fillStyle = fill
      ctx.fill()
    }
    ctx.stroke()
  }
  ctx.lineWidth = 1.65
  ctx.strokeStyle = '#627694'
  for (let v = 20; v <= 100; v += 20) polygon(Array(6).fill(v))
  for (let i = 0; i < 6; i++) {
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(...point(i, 100))
    ctx.stroke()
  }
  ctx.lineWidth = 4
  ctx.strokeStyle = '#70b4ff'
  polygon(stats, '#448cff66')
  stats.forEach((v, i) => {
    const [a, b] = point(i, v)
    ctx.fillStyle = '#b8eaff'
    ctx.fillRect(a - 3, b - 3, 6, 6)
    const [tx, ty] = point(i, 133)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '26px VT, monospace'
    ctx.fillStyle = '#c7dbf8'
    ctx.fillText(axes[i], tx, ty - 9)
    ctx.font = '30px VT, monospace'
    ctx.fillStyle = '#fff'
    ctx.fillText(v, tx, ty + 14)
  })
  ctx.restore()
}
function renderCard(level) {
  return shareCard(view(level), artImage, $('logo'), bundle.qr)
}
function closeLin() {
  clearInterval(typing)
  $('lin').hidden = true
}
function finishSpeech() {
  clearInterval(typing)
  set('message', speech)
}
function tell() {
  if (stage === 'identify') return
  closeLin()
  const d = view()
  speech =
    d.name +
    ' · ' +
    d.latin +
    tr('。', '. ') +
    (lang ? current.display.guideEn : current.display.guideZh)
  $('lin').hidden = false
  set('speaker', tr('林博士', 'Dr. Lin'))
  set('show', tr('显示全文', 'Show all'))
  set('dismiss', tr('关闭', 'Close'))
  set('message', '')
  let i = 0
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) finishSpeech()
  else
    typing = setInterval(
      () => {
        set('message', speech.slice(0, ++i))
        if (i >= speech.length) finishSpeech()
      },
      lang ? 26 : 56,
    )
}
function countdown() {
  if (stage !== 'pending') return
  const left = Math.ceil((expires - Date.now()) / 1000)
  if (left <= 0) {
    saveCard(true)
    return
  }
  const t = [Math.floor(left / 60), left % 60].map((n) => String(n).padStart(2, '0')).join(':')
  $('meter').innerHTML = '<b>100%</b>' + t
}
function actions() {
  const saved = stage === 'saved'
  const wait = waiting()
  set(
    'status',
    wait ? tr('分析中', 'ANALYZING') : saved ? view().name : tr('待收藏', 'READY TO COLLECT'),
  )
  set(
    'primary',
    wait
      ? tr('分析中…', 'ANALYZING…')
      : saved
        ? tr('再扫一次', 'SCAN AGAIN')
        : tr('保存到图鉴', 'SAVE TO DEX'),
  )
  $('primary').disabled = wait
  $('left').hidden = wait
  $('right').hidden = wait
  $('meter').style.gridColumn = wait ? '1/-1' : ''
  $('right').classList.toggle('danger', !saved)
  set('left', saved ? tr('图鉴', 'DEX') : tr('卡片', 'CARD'))
  set('right', saved ? tr('分享', 'SHARE') : tr('丢弃', 'DISCARD'))
  if (saved) set('meter', '1 / 1')
  else countdown()
}
function stats() {
  const d = current
  set('type', d.live ? '连续实测 · 本地记录' : '历史配对 · 分段回放')
  set(
    'source',
    d.live
      ? '从本机启动识别到浏览器显示待收藏卡，含模型预检和本地处理。'
      : '两段来自不同时间的调用。相加仅供回放，不代表一次实际等待。',
  )
  $('firstGuide').hidden = !d.live
  $('firstGuide').innerHTML = d.live ? '讲解出现<strong>' + seconds(d.guideAt) + '</strong>' : ''
  set('recMs', seconds(d.identify))
  set('drawMs', seconds(d.draw))
  const title = d.live ? '成卡用时' : '分段相加'
  const latency = seconds(d.elapsed ?? d.identify + d.draw)
  $('aggregate').innerHTML = title + '<strong class="accent">' + latency + '</strong>'
  const cost = '$' + (d.recognitionCost + d.artCost).toFixed(6)
  set('cost', cost)
  set(
    'caption',
    d.reason === 'feature_fallback'
      ? '讲解使用双语特征兜底。原句中的“镜头”触发了旧校验。'
      : d.id === '47'
        ? '仅讲解原照可见的眼睛和耳朵。坐姿和身体花纹属于插画补全。'
        : '林博士复用本次识别讲解。脚下短枝只作插画支撑。',
  )
  set(
    'summary',
    title +
      ' ' +
      latency +
      (d.live ? ' · 讲解 ' + seconds(d.guideAt) : '') +
      ' · ' +
      cost +
      ' · ' +
      $('caption').textContent,
  )
}
function redraw() {
  if (waiting()) return
  const d = view()
  $('picture').src = current.art
  $('thumb').src = current.art
  set('common', d.name)
  set('latin', d.latin)
  set('tag', tiers[d.tier][lang])
  $('tag').style.background = tiers[d.tier][2]
  showFeatures(d)
  set('description', catalogs[d.latin].intro[lang])
  set('original', tr('点击查看原画', 'View original'))
  set('ovr', 'OVR ' + d.ovr)
  showStats(d.stats)
  const more = document.createElement('u')
  more.textContent = tr('问问林博士', 'Ask Dr. Lin')
  $('fact').replaceChildren('💡 ' + d.fact + ' ', more)
  const date = document.createElement('span')
  date.textContent = d.date
  $('signature').replaceChildren(tr('发现者 · ', 'Found by ') + d.nickname, date)
  set('dexName', d.name)
  set(
    'dexStatus',
    stage === 'saved' ? tr('模拟入鉴 ×1', 'Collected ×1') : tr('预览 · 尚未入鉴', 'Preview only'),
  )
  $('preview').replaceChildren(renderCard(tier()))
}
function langUpdate() {
  $('phone').classList.toggle('en', !!lang)
  $('phone').lang = lang ? 'en' : 'zh-CN'
  $('zh').setAttribute('aria-pressed', !lang)
  $('en').setAttribute('aria-pressed', !!lang)
  const n = $('tier').options.length ? tier() : baseTier()
  $('tier').replaceChildren(...tiers.map((v, i) => new Option(v[lang] + ' · ' + '★'.repeat(i + 1), i)))
  $('tier').value = n
  actions()
  redraw()
}
async function readyCard(row) {
  clearInterval(stepTimer)
  closeLin()
  const token = session
  current = row
  artImage = new Image()
  artImage.src = row.art
  await artImage.decode()
  if (token !== session) return
  stage = 'pending'
  expires = Date.now() + 1800000
  $('viewport').scrollTop = 0
  $('details').hidden = false
  $('wait').hidden = true
  $('hint').hidden = true
  $('tier').value = baseTier()
  $('replay').disabled = false
  $('speed').disabled = false
  toggleTimeline(false)
  document.querySelector('.metrics').hidden = false
  langUpdate()
  stats()
  await $('picture').decode()
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
}
function toggleTimeline(active) {
  for (const panel of document.querySelectorAll('.outputs > div'))
    panel.hidden = panel.id === 'timeline' ? !active : active
}
function guideStage(display) {
  if (stage !== 'identify') return
  current = { ...current, display }
  stage = 'draw'
  if (!seen) {
    seen = true
    tell()
  }
}
function replay(isReal = false) {
  session++
  closeLin()
  const token = session
  clearInterval(stepTimer)
  stage = 'identify'
  seen = false
  real = isReal
  const speed = real ? 1 : Number($('speed').value)
  $('details').hidden = true
  $('wait').hidden = false
  $('subjectPhoto').src = current.photo
  $('viewport').scrollTop = 0
  $('replay').disabled = true
  $('speed').disabled = true
  toggleTimeline(true)
  document.querySelector('.metrics').hidden = true
  actions()
  runStart = performance.now()
  const until = current.elapsed ?? current.identify + current.draw
  const start = current.guideAt ?? current.identify
  const tick = () => {
    if (token !== session) return
    const ms = (performance.now() - runStart) * speed
    if (!real && ms >= until) {
      readyCard(current)
      return
    }
    if (!real && ms >= start) guideStage(current.display)
    const progress =
      stage === 'identify'
        ? Math.min(49, Math.floor((49 * ms) / start))
        : 50 + Math.max(0, Math.min(45, Math.floor((45 * (ms - start)) / (until - start))))
    set(
      'event',
      (ms / 1000).toFixed(1) +
        ' s · ' +
        (stage === 'identify' ? '正在识别，等待物种确认。' : '物种已确认，正在生成插画。'),
    )
    set('meter', tr('预计进度 ', 'EST. PROGRESS ') + progress + '%')
    $('hint').hidden = ms < 15000
    set(
      'hint',
      ms >= 30000
        ? tr('本次分析时间较长，请稍候。', 'Taking longer than usual.')
        : tr('正在进一步分析…', 'Taking a closer look…'),
    )
  }
  stepTimer = setInterval(tick, 70)
  tick()
}
function saveCard(auto = false) {
  if (stage !== 'pending') return
  stage = 'saved'
  actions()
  redraw()
  if (!auto) {
    set('meter', tr('已入鉴', 'SAVED'))
    closeLin()
  }
  if (mode === 'discard' && $('modal').open) $('modal').close()
}
function closePanel() {
  $('modal').close()
}
function button(label, fn) {
  const b = document.createElement('button')
  b.textContent = label
  b.onclick = fn
  return b
}
function openPanel(kind) {
  if (waiting()) return
  mode = kind
  $('hero').hidden = kind === 'discard'
  $('large').classList.remove('big')
  set('close', tr('返回', 'Back'))
  set('feedback', '')
  const box = $('modalActions')
  box.replaceChildren()
  if (kind === 'discard') {
    set('modalTitle', tr('丢弃本次演示卡？', 'Discard this demo card?'))
    box.append(
      button(tr('返回卡片', 'Back to Card'), closePanel),
      button(tr('确认丢弃并回放', 'Discard and replay'), () => {
        if (stage === 'pending') {
          closePanel()
          replay()
        }
      }),
    )
  } else if (['art', 'original'].includes(kind)) {
    set('modalTitle', kind === 'art' ? tr('像素插画', 'Pixel Art') : tr('原照', 'Original'))
    $('large').src = kind === 'art' ? current.art : current.photo
    box.append(
      button(tr('像素插画', 'Pixel Art'), () => openPanel('art')),
      button(tr('原照', 'Original'), () => openPanel('original')),
    )
  } else if (kind === 'dex') {
    set('modalTitle', tr('图鉴 · 本次新增', 'Dex · New card'))
    $('large').src = current.art
    box.append(button(view().name + ' ×1', closePanel))
  } else {
    const preview = kind !== 'share'
    set('modalTitle', preview ? tr('卡片预览', 'Card Preview') : tr('分享收藏卡', 'Share Card'))
    const canvas = renderCard(kind === 'proof' ? tier() : baseTier())
    $('large').src = canvas.toDataURL('image/png')
    if (!preview && stage === 'saved') {
      const download = () => {
        const a = document.createElement('a')
        a.href = canvas.toDataURL('image/png')
        a.download = 'DarwinDex.png'
        a.click()
      }
      box.append(button(tr('保存图片', 'Save Image'), download))
      canvas.toBlob((blob) => {
        if (!blob || mode !== 'share' || !$('modal').open || stage !== 'saved') return
        const files = [new File([blob], 'DarwinDex.png', { type: 'image/png' })]
        if (navigator.share && navigator.canShare?.({ files }))
          box.prepend(
            button(tr('系统分享', 'Share'), async () => {
              try {
                await navigator.share({ files })
              } catch (err) {
                if (err.name !== 'AbortError')
                  set('feedback', tr('请保存图片。', 'Please save the image.'))
              }
            }),
          )
      })
    }
  }
  if (!$('modal').open) $('modal').showModal()
}
function choose(i) {
  current = bundle.cards[i]
  session++
  return readyCard(current)
}
$('primary').onclick = () => {
  if (stage === 'pending') saveCard()
  else if (stage === 'saved') replay()
}
$('left').onclick = () => openPanel(stage === 'pending' ? 'card' : 'dex')
$('right').onclick = () => openPanel(stage === 'pending' ? 'discard' : 'share')
$('sample').onchange = () => choose($('sample').selectedIndex)
$('preview').onclick = () => openPanel('proof')
$('tier').onchange = redraw
$('nick').oninput = redraw
$('close').onclick = closePanel
$('large').onclick = () => $('large').classList.toggle('big')
$('openArt').onclick = () => openPanel('art')
$('original').onclick = () => openPanel('original')
$('fact').onclick = tell
$('bubble').onclick = $('show').onclick = finishSpeech
$('dismiss').onclick = closeLin
$('zh').onclick = () => {
  lang = 0
  closeLin()
  langUpdate()
}
$('en').onclick = () => {
  lang = 1
  closeLin()
  langUpdate()
}
$('replay').onclick = () => replay()
setInterval(countdown, 500)
async function init() {
  $('logo').src = bundle.brand
  $('portrait').src = bundle.lin
  $('sample').replaceChildren(
    ...bundle.cards.map(
      (r, i) =>
        new Option(
          r.live
            ? '09 · 树麻雀 · 连续实测'
            : r.id + ' · ' + { '03': '白猫', '09': '树麻雀', 47: '半脸猫' }[r.id] + ' · B 版',
          i,
        ),
    ),
  )
  await Promise.all([
    $('logo').decode(),
    $('portrait').decode(),
    ...[...document.fonts].map((f) => f.load()),
  ])
  await document.fonts.ready
  await choose(0)
}
window.loaded = init()
