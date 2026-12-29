import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { Input } from '../../_ui/base/input'
import { scrollToContentStart } from '../../_lib/scroll'
import { Button } from '../../_ui/base/button'
import { approval } from './approval'
import { ContentLanguage } from '../../_ui/content-language'
import { ActionBar } from '../../_ui/action-bar'
import { usePublication } from './use-publication'
import { PublicationDialog } from './publication'
import { useEffect, useRef, useState } from 'react'
import { useLeaveGuard } from '../../_lib/leave-guard'
import ui from './species.module.css'
import { type Decision, type Review } from './editing'
import type { AssetProps } from './artwork'
import { Samples } from './samples'
import { SurfaceView, type Surface } from './surfaces'
import css from './catalog.module.css'
import s from './preview.module.css'

// Keep local evidence while a session check removes protected content from the DOM.
export function useReviewProgress() {
  const [result, setResult] = useState<Review>()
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
  const [submitted, setSubmitted] = useState<string>()
  const request = useRef<{ input: string; id: string }>(null)
  const [files, setFiles] = useState<Partial<Record<keyof Decision['samples'], File>>>({})
  return {
    result,
    setResult,
    seen,
    setSeen,
    reference,
    setReference,
    samples,
    setSamples,
    checks,
    setChecks,
    submitted,
    setSubmitted,
    request,
    files,
    setFiles,
  }
}

export function Preview({
  progress,
  t,
  record,
  editing,
  back,
  onPublished,
  initial,
}: Omit<AssetProps, 'name'> & {
  onPublished: () => void
  initial: Review
  progress: ReturnType<typeof useReviewProgress>
}) {
  const { content, version } = editing.draft!
  const { busy, language, setLanguage } = editing
  const [surface, setSurface] = useState<Surface>(() => {
    const view = new URLSearchParams(window.location.search).get('surface')
    return view === 'dex' || view === 'share' ? view : 'card'
  })
  const [panel, setPanel] = useState<'review' | 'samples'>(() =>
    new URLSearchParams(window.location.search).get('panel') === 'samples' ? 'samples' : 'review',
  )
  useEffect(() => {
    const url = new URL(window.location.href)
    if (!url.pathname.endsWith('/preview')) return
    url.searchParams.set('surface', surface)
    url.searchParams.set('lang', language)
    url.searchParams.set('panel', panel)
    if (url.href !== window.location.href) window.history.replaceState(null, '', url)
  }, [surface, language, panel])
  const {
    setResult,
    seen,
    setSeen,
    reference,
    setReference,
    samples,
    setSamples,
    checks,
    setChecks,
    submitted,
    setSubmitted,
    request,
    files,
    setFiles,
  } = progress
  const result = progress.result ?? initial
  const evidence = JSON.stringify({ checks, samples, reference })
  const changed = submitted
    ? submitted !== evidence
    : Boolean(reference || Object.values(samples).some(Boolean) || Object.values(checks).some(Boolean))
  useLeaveGuard(changed, t)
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
    artwork: t('Species silhouette', '物种剪影'),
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
    reused: t(
      'A photo was used in an earlier review. Choose four new photos.',
      '有照片与历史审核样本重复，请换用四张未使用过的照片。',
    ),
    language: t('Complete both languages.', '请补齐两种语言。'),
    glyphs: t('Replace missing glyphs.', '请修正缺字。'),
    profile: t(
      'Check rarity, all six scores, at least 5 facts and 3 clues.',
      '请检查稀有度、六项属性，并补齐至少 5 条小知识和 3 条线索。',
    ),
    artwork: t('Select a silhouette.', '请选择物种剪影。'),
    rights: t('Verify artwork rights.', '请核对素材许可。'),
    range: t('Repair or hide the map.', '请修正或隐藏地图。'),
  }
  const { decision, blockers } = result
  const distinct = new Set(Object.values(samples).filter(Boolean)).size === 4
  const panels = {
    review: t('Review checklist', '审核清单'),
    samples: t('Test samples', '测试样本'),
  }
  const guidance = {
    dex: t(
      'Check the collected tile and the locked silhouette. Locked names should be hidden.',
      '核对已收集的图鉴格和未解锁的剪影，未解锁时应隐藏名称。',
    ),
    card: t(
      'Check names, artwork, scores and text in both languages.',
      '核对名称、插画、数值及中英文排版。',
    ),
    share: t(
      'Check frame, stars, OVR, credit and QR. Exclude original photos and private locations.',
      '核对卡框、星数、OVR、署名和二维码。不得显示原照或私人地点。',
    ),
  }
  const languages = { en: 'English', zh: t('Simplified Chinese', '简体中文') }
  const views = Object.keys(tabs) as Surface[]
  const missing = [
    content.name,
    content.trait,
    content.introduction,
    ...content.facts,
    ...content.clues,
  ].some((item) => !item[language].trim())
  // Only open confirmation automatically for approvals completed in this view.
  const [entryReview] = useState(result)
  const publication = usePublication(record.speciesId, entryReview, result, editing)
  const resume = publication.stage === 'approved' && !changed
  const [ack, setAck] = useState(false)
  const complete =
    (!editing.assets?.distribution || !!editing.assets.distribution.geojson) &&
    (result.retest
      ? distinct && !!reference.trim() && Object.values(checks).every(Boolean)
      : !result.warnings?.length || ack)
  const approvalHint = blockers.length
    ? reasons[blockers[0]!]
    : seen.length < 6
      ? t('View all six previews.', '请查看全部六个双语预览。')
      : !distinct
        ? t('Choose four distinct samples.', '请选择四张不同的测试样本。')
        : !reference.trim()
          ? t('Enter the test report.', '请填写测试报告。')
          : !complete
            ? t('Complete all eight checks.', '请完成八项人工审核。')
            : undefined
  const key = surface + language
  function submit(outcome: Decision['outcome']) {
    const input = JSON.stringify({ outcome, checks, samples, reference, revision: result.revision })
    if (request.current?.input !== input) request.current = { input, id: crypto.randomUUID() }
    editing.review(
      record.speciesId,
      (next) => {
        setResult(next)
        setPanel('review')
        if (next.retest) setChecks((prev) => ({ ...prev, similar: false }))
        if (next.receipt && next.decision?.requestId === next.receipt.requestId) {
          setSubmitted(
            JSON.stringify({
              checks: next.retest ? { ...checks, similar: false } : checks,
              samples,
              reference,
            }),
          )
          scrollToContentStart()
        }
      },
      !result.retest && outcome === 'approve'
        ? { ...approval(result), requestId: request.current.id }
        : {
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
  return (
    <div className={ui.editor}>
      <div className={ui.bar}>
        <div className={ui.title}>
          <h1>{content.name[language] || record.scientificName}</h1>
          <small>
            {t('Candidate version', '候选版本')} {version}
          </small>
        </div>
        <ContentLanguage
          t={t}
          value={language}
          onChange={setLanguage}
          label={t('Preview language', '预览语言')}
          disabled={busy}
        />
      </div>
      <div className={s.layout}>
        <div className={s.stage}>
          <nav className={css.path} aria-label={t('Preview', '预览')}>
            {views.map((tab) => (
              <button key={tab} aria-pressed={surface === tab} onClick={() => setSurface(tab)}>
                {tabs[tab]}
              </button>
            ))}
          </nav>
          <div className={s.display}>
            <SurfaceView
              key={key}
              t={t}
              record={record}
              editing={editing}
              language={language}
              surface={surface}
              seen={() => setSeen((current) => (current.includes(key) ? current : [...current, key]))}
            />
          </div>
          <small>
            {surface === 'share'
              ? '1200 × 1600 PNG · ' + t('Silhouette placeholder', '剪影占位')
              : t(
                  'Sample only · silhouette stands in for player art',
                  '示例预览 · 剪影代替玩家个体插画',
                )}
          </small>
        </div>
        <div className={css.stack}>
          {!result.retest ? (
            <>
              <section className={s.review}>
                <h2 className={ui.heading}>
                  <ShieldCheck />
                  {t('Quality checks', '质检结果')}
                </h2>
                {!blockers.length && !result.warnings?.length && (
                  <div className="flex items-center gap-2 rounded-lg bg-success/10 p-3 text-success">
                    <CheckCircle2 size={18} />
                    {t('Required fields and assets passed checks.', '必填资料与素材检查通过。')}
                  </div>
                )}
                {blockers.map((k) => (
                  <p role="alert" key={k}>
                    {reasons[k]}
                  </p>
                ))}
                {!!result.warnings?.length && (
                  <label>
                    <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                    {t('I reviewed these warnings', '已人工复核以下存疑项')} ·{' '}
                    {result.warnings
                      .map((w) =>
                        w === 'clue' ? t('Name in clue', '线索泄名') : t('Repeated content', '内容重复'),
                      )
                      .join('、')}
                  </label>
                )}
              </section>
              <section className={s.copy}>
                <div>
                  <h3>{t('Introduction', '物种说明')}</h3>
                  <p>{content.introduction[language]}</p>
                </div>
                <div>
                  <h3>{t('Species trait', '物种性状')}</h3>
                  <p>{content.trait[language]}</p>
                </div>
                <h3>{t('Facts', '小知识')}</h3>
                <ol>
                  {content.facts.map((item, i) => (
                    <li key={i}>{item[language]}</li>
                  ))}
                </ol>
                <h3>{t('Clues', '发现线索')}</h3>
                <ol>
                  {content.clues.map((item, i) => (
                    <li key={i}>{item[language]}</li>
                  ))}
                </ol>
              </section>
            </>
          ) : (
            <>
              <nav className={css.path} aria-label={t('Review', '审核')}>
                {(Object.keys(panels) as (keyof typeof panels)[]).map((k) => (
                  <button key={k} aria-pressed={panel === k} onClick={() => setPanel(k)}>
                    {panels[k]}
                  </button>
                ))}
              </nav>
              {panel === 'review' && (
                <section className={s.review}>
                  <div className={ui.bar}>
                    <h2>{t('Human review', '人工审核')}</h2>
                    <small className="rounded-full bg-accent px-3 py-1 font-semibold text-primary">
                      {Object.values(checks).filter(Boolean).length}/8
                    </small>
                  </div>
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
                            {k === 'scores'
                              ? t('Facts, clues and scores', '小知识、线索与数值')
                              : rows[k]}
                            <b>
                              {decision.checks[k]
                                ? t('Verified', '已核实')
                                : t('Not verified', '未核实')}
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
                      </label>
                    ))}
                  </div>
                  <div className={s.progress}>
                    <div className={ui.bar}>
                      <h2>{t('Bilingual previews', '双语预览')}</h2>
                      <output>{seen.length}/6</output>
                    </div>
                    {(['en', 'zh'] as const).map((code) => (
                      <div className={s.track} key={code}>
                        <span>{languages[code]}</span>
                        {views.map((view) => (
                          <button
                            key={view}
                            disabled={busy}
                            aria-label={languages[code] + ' · ' + tabs[view]}
                            data-seen={seen.includes(view + code)}
                            aria-current={view === surface && code === language ? 'true' : undefined}
                            onClick={() => {
                              setLanguage(code)
                              setSurface(view)
                            }}
                          >
                            {seen.includes(view + code) ? '✓ ' : ''}
                            {tabs[view]}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                  {missing && (
                    <small role="alert">
                      {t('Translation missing in this language.', '当前语言的资料不完整。')}
                    </small>
                  )}
                  <div className="note">{guidance[surface]}</div>
                </section>
              )}
              <div hidden={panel !== 'samples'}>
                <div className={css.stack}>
                  <Samples
                    files={files}
                    select={(slot, file) => setFiles((prev) => ({ ...prev, [slot]: file }))}
                    t={t}
                    change={(slot, hash) => {
                      if (hash && samples[slot] === hash) return
                      setSamples((prev) => ({ ...prev, [slot]: hash }))
                      setChecks((prev) => ({ ...prev, similar: false }))
                      if (result.blockers.includes('reused'))
                        setResult({ ...result, blockers: result.blockers.filter((b) => b !== 'reused') })
                    }}
                  />
                  <section>
                    {Object.values(samples).filter(Boolean).length === 4 && !distinct && (
                      <p role="alert">
                        {t(
                          'Duplicate samples. Choose four different photos.',
                          '样本重复，请选择四张不同的照片。',
                        )}
                      </p>
                    )}
                    <label>
                      {t(
                        'Test report ID, confirmed similar species and result',
                        '测试报告编号、核实的相似种和结论',
                      )}
                      <Input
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
                  </section>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      <ActionBar className={`${ui.footer} ${ui.workflow} ${s.footer}`}>
        <Button variant="outline" disabled={busy} onClick={back}>
          {t('Edit draft', '编辑草稿')}
        </Button>
        {editing.message ??
          (result.retest && !resume && panel !== 'samples' && (!reference.trim() || !distinct) ? (
            <button className={s.evidence} onClick={() => setPanel('samples')}>
              {t('Add samples and report', '补充样本与测试报告')}
            </button>
          ) : (
            <small className={s.evidence}>
              {resume
                ? t('Approved, awaiting publication.', '审核已通过，待发布。')
                : t('Confirm changes before publishing.', '审核后请确认发布内容。')}
            </small>
          ))}
        <div className={ui.buttons}>
          {result.retest && (
            <>
              <Button
                variant="destructive"
                title={
                  !reference.trim() || !samples.similar
                    ? t('Add a similar species sample and report.', '请补充相似种样本和测试报告。')
                    : undefined
                }
                disabled={busy || !reference.trim() || !samples.similar}
                onClick={() => submit('misissued')}
              >
                {t('Record wrong card', '记录误发')}
              </Button>
              <Button
                variant="outline"
                title={!reference.trim() ? t('Enter the test report.', '请填写测试报告。') : undefined}
                disabled={busy || !reference.trim()}
                onClick={() => submit('return')}
              >
                {t('Return for edits', '退回修改')}
              </Button>
            </>
          )}
          <Button
            title={resume || !result.retest ? undefined : approvalHint}
            disabled={busy || (!resume && (!complete || !!blockers.length))}
            onClick={() => (resume ? publication.prepare() : submit('approve'))}
          >
            {resume ? t('Continue publishing', '继续发布') : t('Approve and publish', '审核并发布')}
          </Button>
        </div>
      </ActionBar>
      <PublicationDialog
        t={t}
        editing={editing}
        reasons={reasons}
        publication={publication}
        edit={back}
        done={onPublished}
      />
    </div>
  )
}
