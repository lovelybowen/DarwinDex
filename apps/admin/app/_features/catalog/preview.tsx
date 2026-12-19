import { useRef, useState } from 'react'
import { rarity } from '@darwindex/ui/rarity'
import { Modal, primary, type Decision, type Review } from './editing'
import { Picture, type AssetProps } from './artwork'
import { Sources } from './source'
import { Samples } from './samples'
import { SurfaceView, type Surface } from './surfaces'
import css from './catalog.module.css'
import s from './preview.module.css'

export function Preview({
  t,
  record,
  editing,
  back,
  release,
  initial,
}: AssetProps & { release: () => void; initial: Review }) {
  const { content, version } = editing.draft!
  const { selected, distribution } = editing.assets!
  const { busy, language, setLanguage } = editing
  const [surface, setSurface] = useState<Surface>('card')
  const [dialog, setDialog] = useState<'language' | 'ready'>()
  const [result, setResult] = useState(initial)
  const [seen, setSeen] = useState<string[]>([])
  const [reference, setReference] = useState('')
  const [samples, setSamples] = useState<Decision['samples']>({})
  const [checks, setChecks] = useState<Decision['checks']>({
    identity: false,
    translations: false,
    scores: false,
    artwork: false,
    similar: false,
    rights: false,
    glyphs: false,
    previews: false,
  })
  const tabs = {
    dex: t('Dex tile', '图鉴格'),
    card: t('Individual card', '个体卡'),
    share: t('Share PNG', '分享图'),
  }
  const rows = {
    identity: t('Identity, aliases & mappings', '物种、其他学名与映射'),
    translations: t('English / Chinese · Facts verified', '中英文与事实核对'),
    scores:
      content.facts.length +
      t(' facts · ', ' 条小知识 · ') +
      content.clues.length +
      t(' clues · Scores approved', ' 条线索 · 数值核对'),
    artwork: t('Artwork and silhouette', '标准图和剪影'),
    similar: t('Similar species test · No wrong cards', '相似种测试 · 无误发'),
    rights: t('Source rights & credits', '出处、许可与署名'),
    glyphs: t('All glyphs readable in both languages', '两种语言的文字均可读'),
    previews: t('All six previews checked', '已核对六次预览'),
  }
  const reasons: Record<Review['blockers'][number], string> = {
    category: t('Choose an active category.', '请选择可用分类。'),
    source: t('Verify the taxonomy source.', '请核对分类出处。'),
    mapping: t('Resolve conflicting mappings.', '请先处理映射冲突。'),
    correction: t('Correct the draft before retesting.', '请修正草稿后复验。'),
    reused: t('Choose independent samples.', '请换用独立样本。'),
    language: t('Complete both languages.', '请补齐两种语言。'),
    glyphs: t('Replace missing glyphs.', '请修正缺字。'),
    profile: t('Complete scores, facts and clues.', '请补齐数值、小知识和线索。'),
    artwork: t('Select both artwork files.', '请选择标准图和剪影。'),
    rights: t('Verify artwork rights.', '请核对素材许可。'),
    range: t('Repair or hide the map.', '请修正或隐藏地图。'),
  }
  const { decision, blockers } = result
  const distinct = new Set(Object.values(samples).filter(Boolean)).size === 4
  const card = surface === 'card'
  const previousFocus = useRef<HTMLElement | null>(null)
  const complete =
    seen.length === 6 && distinct && !!reference.trim() && Object.values(checks).every(Boolean)
  const key = surface + language
  const request = useRef<{ input: string; id: string }>(null)
  function submit(outcome: Decision['outcome']) {
    previousFocus.current = document.activeElement as HTMLElement
    const input = JSON.stringify({ outcome, checks, samples, reference, revision: result.revision })
    if (request.current?.input !== input) request.current = { input, id: crypto.randomUUID() }
    editing.review(
      record.speciesId,
      (next) => {
        setResult(next)
        if (next.retest) setChecks((prev) => ({ ...prev, similar: false }))
        if (next.receipt && next.decision?.requestId === next.receipt.requestId) {
          if (outcome === 'approve' && !next.blockers.length) setDialog('ready')
          else window.scrollTo(0, 0)
        }
      },
      {
        version,
        requestId: request.current.id,
        assets: editing.assets!.version,
        revision: result.revision,
        checks: { ...checks, similar: outcome === 'misissued' ? false : checks.similar },
        samples,
        reference,
        outcome,
      },
    )
  }
  function change(surface: Surface) {
    setSurface(surface)
    window.scrollTo(0, 0)
  }
  function openLanguage() {
    previousFocus.current = document.activeElement as HTMLElement
    setDialog('language')
  }
  function close() {
    setDialog(undefined)
    requestAnimationFrame(() => previousFocus.current?.focus())
  }
  const edit = (
    <button className={css.secondary} disabled={busy} onClick={back}>
      {t('Edit draft', '编辑草稿')}
    </button>
  )
  return (
    <>
      <div className="row">
        <div>
          <h1>{t('Species Preview', '物种预览')}</h1>
          <small>
            {record.speciesId} · {content.name[language]} · {t('Candidate version', '候选版本')}{' '}
            {version}
          </small>
        </div>
        <div className={css.actions}>
          <button className={css.secondary} onClick={openLanguage}>
            {language === 'en' ? 'English' : '简体中文'} ▾
          </button>
          {!card && (
            <button className={css.secondary} onClick={() => change('card')}>
              {t('Back to card', '返回卡片')}
            </button>
          )}
          {edit}
          {card && (
            <button
              className={primary}
              disabled={busy || !complete || !!blockers.length}
              onClick={() => submit('approve')}
            >
              {t('Review release', '通过审核')}
            </button>
          )}
        </div>
      </div>
      <div className={css.path}>
        {(Object.keys(tabs) as Surface[]).map((tab) => (
          <button key={tab} aria-pressed={surface === tab} onClick={() => change(tab)}>
            {tabs[tab]}
          </button>
        ))}
      </div>
      {editing.message}
      <div className={card ? s.card : s.split}>
        <SurfaceView
          key={key}
          t={t}
          record={record}
          editing={editing}
          language={language}
          surface={surface}
          seen={() => setSeen((current) => (current.includes(key) ? current : [...current, key]))}
        />
        <div className={css.stack}>
          <div hidden={!card}>
            <div className={css.stack}>
              <section>
                <h2>
                  {t('Human review', '人工审核')} ·{' '}
                  {decision ? t('New review', '再次核对') : t('Check each item', '请逐项核对')}
                </h2>
                {decision && (
                  <details className={s.record}>
                    <summary>
                      {t('Last decision', '上次结论')} · {t('Draft', '草稿')} {decision.version} ·{' '}
                      {!result.current && t('Earlier version · ', '旧版 · ')}
                      {decision.outcome === 'approve'
                        ? t('Approved', '审核通过')
                        : decision.outcome === 'misissued'
                          ? t('Wrong card recorded', '已记录误发')
                          : t('Returned for edits', '已退回修改')}{' '}
                      · {decision.reference}
                    </summary>
                    <div className={css.lines}>
                      {(Object.keys(rows) as (keyof typeof rows)[]).map((k) => (
                        <div key={k}>
                          {k === 'scores' ? t('Facts, clues and scores', '小知识、线索与数值') : rows[k]}
                          <b>
                            {decision.checks[k] ? t('Verified', '已核实') : t('Not verified', '未核实')}
                          </b>
                        </div>
                      ))}
                    </div>
                  </details>
                )}
                {result.retest && (
                  <div className="note warn">
                    {t(
                      'Wrong card reported. Correct the draft and retest with independent photos.',
                      '已发现误发，请修正并用独立照片复验。',
                    )}
                  </div>
                )}
                {blockers.map((code) => (
                  <p role="alert" key={code}>
                    {reasons[code]}
                  </p>
                ))}
                <div className={s.checks}>
                  {(Object.keys(rows) as (keyof typeof rows)[]).map((k) => (
                    <label key={k}>
                      {rows[k]}
                      <span>
                        {k === 'previews'
                          ? seen.length + '/6'
                          : checks[k]
                            ? t('Verified', '已核实')
                            : t('Review', '待核对')}
                        <input
                          type="checkbox"
                          checked={checks[k]}
                          disabled={
                            busy ||
                            (k === 'previews' && seen.length < 6) ||
                            (k === 'similar' && !distinct)
                          }
                          onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })}
                        />
                      </span>
                    </label>
                  ))}
                </div>
                <div className="note">
                  {t(
                    'Check all three views in both languages, verify each item and record independent test evidence. Approval does not publish.',
                    '请核对两种语言下的三类画面和各项资料，记录独立测试依据。审核通过后仍需另行发布。',
                  )}
                </div>
              </section>
              <Samples
                t={t}
                change={(slot, hash) => {
                  setSamples((prev) => ({ ...prev, [slot]: hash }))
                  setChecks((prev) => ({ ...prev, similar: false }))
                  if (result.blockers.includes('reused'))
                    setResult((prev) => ({
                      ...prev,
                      blockers: prev.blockers.filter((b) => b !== 'reused'),
                    }))
                }}
              />
              <section>
                <label>
                  {t(
                    'Test report ID, confirmed similar species and result',
                    '测试报告编号、核实的相似种和结论',
                  )}
                  <input
                    value={reference}
                    disabled={busy}
                    maxLength={500}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </label>
                <small>
                  {t(
                    'Use a reference only. Keep photos and private links out of the report ID.',
                    '仅填写脱敏依据，请勿填写私人链接。',
                  )}
                </small>
                <div className={css.actions}>
                  <button
                    className={css.secondary}
                    disabled={busy || !reference.trim()}
                    onClick={() => submit('return')}
                  >
                    {t('Return for edits', '退回修改')}
                  </button>
                  <button
                    className={css.secondary}
                    disabled={busy || !reference.trim() || !samples.similar}
                    onClick={() => submit('misissued')}
                  >
                    {t('Record wrong card', '记录误发')}
                  </button>
                </div>
              </section>
              <section>
                <h2>{t('Artwork and credits', '素材和署名')}</h2>
                <div className={css.actions}>
                  <Picture value={selected?.illustration} size={80} label={t('Artwork', '标准图')} />
                  <Picture
                    value={selected?.silhouette}
                    size={24}
                    label={t('Silhouette 24', '剪影 24')}
                  />
                  {selected?.rights}
                </div>
                {distribution ? (
                  <div>{Object.values(distribution.record).join(' · ')}</div>
                ) : (
                  <small>{t('No range map · Optional', '无分布地图 · 可选')}</small>
                )}
                <small>FieldPixel · VT323 · Press Start 2P · SIL OFL</small>
              </section>
              <Sources t={t} record={record} />
              <section>
                <h2>{t('Facts & clues', '小知识与线索')}</h2>
                {[...content.facts, ...content.clues].map((item, i) => (
                  <div key={i}>
                    {item.en}
                    <br />
                    <span lang="zh">{item.zh}</span>
                  </div>
                ))}
              </section>
            </div>
          </div>
          {!card && (
            <>
              <section>
                <h2>{t('Preview checks', '预览核对')}</h2>
                <div className={css.lines}>
                  <div>
                    {t('English name', '英文名')}
                    <b>{content.name.en}</b>
                  </div>
                  <div>
                    {t('Scientific name', '学名')}
                    <b>{record.scientificName}</b>
                  </div>
                  <div>
                    {t('Tier', '档位')}
                    <b>{content.rarity && rarity(content.rarity, language === 'en').label}</b>
                  </div>
                  <div>
                    {t('Simplified Chinese', '简体中文')}
                    <button className={s.link} onClick={openLanguage}>
                      {t('Review translation', '核对翻译')}
                    </button>
                  </div>
                  <div>
                    {t('Surface', '画面')}
                    <b>{surface === 'dex' ? t('Player Dex', '玩家图鉴') : '1200 × 1600 PNG'}</b>
                  </div>
                </div>
                <div className="note">
                  {surface === 'dex'
                    ? t(
                        'Check the collected tile and the hidden silhouette at grid size. Uncollected entries must hide their names.',
                        '请核对图鉴格和未解锁的剪影，未解锁时隐藏名称。',
                      )
                    : t(
                        'Verify artwork, frame, stars, OVR, attribution and QR. Exclude original photos and private locations.',
                        '核对插画、卡框、星数、OVR、署名和二维码。不得显示原照和私人地点。',
                      )}
                </div>
              </section>
              <section>
                <h2>{t('Verification', '核验')}</h2>
                {t(
                  'Use approved samples. Check English and Simplified Chinese before releasing.',
                  '请使用已核实的样本，发布前核对英文和简体中文。',
                )}
              </section>
            </>
          )}
        </div>
      </div>
      {dialog && (
        <Modal
          title={
            dialog === 'ready'
              ? t('Ready for release review', '已通过审核')
              : t('Language review', '语言核对')
          }
          close={close}
        >
          {dialog === 'ready' ? (
            t(
              'No changes are live yet. Select this draft during catalog publication.',
              '修改尚未生效，发布时可选择此草稿。',
            )
          ) : (
            <>
              {(['en', 'zh'] as const).map((code) => (
                <button
                  key={code}
                  className={s.language}
                  aria-pressed={language === code}
                  onClick={() => {
                    setLanguage(code)
                    close()
                  }}
                >
                  <span>{code === 'en' ? 'English' : t('Simplified Chinese', '简体中文')}</span>
                  <b>
                    {[
                      content.name,
                      content.trait,
                      content.introduction,
                      ...content.facts,
                      ...content.clues,
                    ].some((item) => !item[code].trim())
                      ? t('Translation missing', '资料不全')
                      : seen.includes(surface + code)
                        ? t('Preview available', '已有预览')
                        : t('Check translation', '核对翻译')}
                  </b>
                </button>
              ))}
              <small>
                {t(
                  'Review the translated fields in the editor. Verify layout and glyphs in both languages.',
                  '请在草稿中核对翻译，检查两种语言的排版和字形。',
                )}
              </small>
            </>
          )}
          <div className={css.actions}>
            <button className={css.secondary} data-cancel onClick={close}>
              {t('Back', '返回')}
            </button>
            {dialog === 'ready' && (
              <button className={primary} onClick={release}>
                {t('Select drafts', '选择草稿')}
              </button>
            )}
            {dialog === 'language' && (
              <button className={primary} disabled={busy} onClick={back}>
                {t('Edit translations', '编辑翻译')}
              </button>
            )}
          </div>
        </Modal>
      )}
    </>
  )
}
