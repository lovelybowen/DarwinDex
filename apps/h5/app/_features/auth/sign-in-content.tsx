import { useEffect, useRef, useState, type ReactNode } from 'react'
import s from './sign-in.module.css'

type Translate = (zh: string, en: string) => string

type PolicyProps = { tr: Translate; privacyOnly?: boolean; children?: ReactNode }

export function Policy({ tr, privacyOnly = false, children }: PolicyProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLAnchorElement | null>(null)
  const outside = useRef(false)
  const reading = useRef<HTMLDivElement>(null)
  const [documentName, setDocumentName] = useState('')
  useEffect(() => {
    function update() {
      const hash = location.hash
      setDocumentName(hash === '#privacy' || (!privacyOnly && hash === '#terms') ? hash : '')
    }
    update()
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [privacyOnly])
  useEffect(() => {
    const panel = dialog.current!
    if (documentName) {
      panel.showModal()
      panel.scrollTop = 0
      if (reading.current) reading.current.scrollTop = 0
    } else if (panel.open) {
      panel.close()
      trigger.current?.focus({ preventScroll: true })
    }
  }, [documentName])
  function close() {
    if (trigger.current) history.back()
    else {
      history.replaceState(history.state, '', location.pathname + location.search)
      setDocumentName('')
    }
  }
  const privacy = documentName === '#privacy'
  const details = privacy
    ? [
        [
          tr('账号与登录', 'Your account'),
          tr(
            '邮箱验证码用于确认邮箱归属和找回原账号。成年和地区准入另行核验。',
            'An email code verifies your address and lets you return to your account. Age and regional eligibility are checked separately.',
          ),
        ],
        [
          tr('预览与访问', 'Preview and access'),
          tr(
            '取景预览不上传。提交的照片用于 AI 识别与绘图。待收藏期间保留原照，授权管理员查看原照会留下记录。处理结束且最终未成卡的原照会清理。',
            'Camera previews stay on your device. AI uses submitted photos for identification and illustration. Pending cards retain their originals. Administrator access is logged. Originals from unsuccessful scans are cleared after processing ends.',
          ),
        ],
        [
          tr('两种位置许可', 'Location choices'),
          tr(
            '仅保存地点时，识别请求不含位置。地区辅助识别须另行告知、授权并通过核验。届时只可向识别服务发送国家或省州名，不发送坐标。未核准前不发送地区。',
            'Saving a location sends no location data to the identification service. Regional assistance needs separate notice, permission and approval. Only a country or state/province name may then be sent, never coordinates. No region is sent before approval.',
          ),
        ],
        [
          tr('反馈与删除', 'Feedback and deletion'),
          tr(
            '仅授权管理员可查反馈和附件。删卡会清除关联地点。注销须重新验证邮箱并确认，随后停止私人访问。已收藏卡与原照一起备份，恢复时须重新执行删除和撤权。',
            'Only authorized administrators can read feedback and attachments. Deleting a card removes its location. Account deletion requires a fresh email code and confirmation, then ends private access. Backups include collected cards and originals. Restoring a backup must reapply deletions and access restrictions.',
          ),
        ],
      ]
    : [
        [
          tr('登录与准入', 'Sign-in and eligibility'),
          tr(
            '使用自己的邮箱接收验证码。仅符合首发地区准入条件的成年人可注册并扫描。',
            'Use your own email to receive a sign-in code. Only adults eligible in supported regions can register and scan.',
          ),
        ],
        [
          tr('免费次数与返还', 'Free scans and refunds'),
          tr(
            '在个人资料查看今日免费扫描次数，按注册时区午夜重置。确认系统最终失败或物种暂停时返还一次，跨日确认时在确认日补发。丢弃不退次。',
            'Check Profile for your daily free scans. They reset at midnight in your registration time zone. A confirmed system failure or species suspension refunds one scan on the day of confirmation. Discarding does not refund a scan.',
          ),
        ],
        [
          tr('分享权限', 'Sharing cards'),
          tr(
            '仅可分享自己已入鉴且有权使用的卡图。分享图含昵称和插画，不含私人原照或坐标。',
            'Share only collected card images you have the right to use. They include your nickname and the illustration, but no private original or coordinates.',
          ),
        ],
      ]
  const sections = privacy
    ? [
        [
          tr('你的照片', 'Your photos'),
          tr(
            '点按 SCAN 后，手机会拍摄并提交一张照片，用于识别动物和生成像素插画。授权管理员可查看保留的原照。',
            'When you tap SCAN, your phone takes and sends one photo. We use it to identify the animal and create a pixel illustration. Authorized administrators can inspect retained originals.',
          ),
        ],
        [
          tr('私人发现', 'Private discoveries'),
          tr(
            '经你允许，我们会单独保存拍摄位置，只有你能看到地点标记。拒绝也能扫描。',
            'If you allow location access, we save the capture location separately. Only you can see your marker. Saying no won’t prevent you from scanning.',
          ),
        ],
        [
          tr('保留和删除数据', 'Keeping and removing data'),
          tr(
            '已收藏卡片与原照一起保留，直到你删卡或注销账号。丢弃待收藏卡会移除本次观察、照片和地点。',
            'Your saved cards and original photos stay together until you delete a card or your account. Discarding a pending card removes the observation, photo and location.',
          ),
        ],
        [
          tr('分享', 'Sharing'),
          tr(
            '分享图包含昵称和卡片插画，不包含原照或发现地点。已转发的图片无法撤回。',
            'The exported image contains your nickname and the card artwork. It excludes the original photo and discovery location. Copies sent to others cannot be recalled.',
          ),
        ],
      ]
    : [
        [
          tr('谁可以玩', 'Who can play'),
          tr(
            'DarwinDex 仅面向成年人。请使用自己的邮箱，并妥善保管验证码。',
            'DarwinDex is for adults. Use an email address you control and keep your verification codes private.',
          ),
        ],
        [
          tr('负责任地探索', 'Exploring responsibly'),
          tr(
            '请保持安全距离，拍摄真实动物。尊重野生动物、当地规定和他人隐私。',
            'Photograph real animals from a safe distance. Respect wildlife, local rules and other people’s privacy.',
          ),
        ],
        [
          tr('扫描与卡片', 'Scans and cards'),
          tr(
            '每日扫描次数有限，平台可能暂停新扫描。成卡后如未手动收藏或丢弃，满 30 分钟会自动入鉴。',
            'Daily scans are limited. The platform may pause new scans. Cards save automatically 30 minutes after creation unless you save or discard them first.',
          ),
        ],
        [
          tr('关于识别', 'About identifications'),
          tr(
            '识别结果可能有误。游戏评分和稀有度仅供收藏参考，不代表野生动物的安全性或保护现状。',
            'Results can be wrong. Game ratings and rarity are for collecting. They do not measure wildlife safety or conservation status.',
          ),
        ],
        [
          tr('反馈', 'Feedback'),
          tr(
            '如遇问题，请通过个人资料或卡片菜单中的反馈联系我们。',
            'Use Feedback in Profile or the card menu to let us know about a problem.',
          ),
        ],
      ]
  const link = (href: string, title: string) => (
    <a href={href} onClick={(e) => (trigger.current = e.currentTarget)}>
      {title}
    </a>
  )
  const privacyLink = link('#privacy', tr(children ? '《隐私政策》' : '隐私政策', 'Privacy Policy'))
  const termsLink = link('#terms', tr(children ? '《用户协议》' : '用户协议', 'Terms of Use'))
  return (
    <>
      {children ? (
        <div className={s.agreement}>
          {children}
          <span id="consent-copy">
            <label htmlFor="consent">{tr('我已阅读并同意', 'I agree to the ')}</label>
            {privacyLink}
            {tr('和', ' and ')}
            <span className={s.lastTerm}>
              {termsLink}
              {tr('。', '.')}
            </span>
          </span>
        </div>
      ) : (
        <nav className={s.policies}>
          {privacyLink}
          {!privacyOnly && (
            <>
              <i aria-hidden />
              {termsLink}
            </>
          )}
        </nav>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="policy-title"
        className={s.legal}
        onPointerDown={(e) => {
          outside.current = e.target === e.currentTarget
        }}
        onClick={(e) => {
          if (outside.current && e.target === e.currentTarget) close()
          outside.current = false
        }}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
      >
        {documentName && (
          <>
            <div className={s.legalTitle}>
              <h1 id="policy-title">
                {privacy ? tr('隐私政策', 'Privacy Policy') : tr('用户协议', 'Terms of Use')}
              </h1>
            </div>
            <div className={s.reading} tabIndex={0} ref={reading}>
              {[...sections, ...details].map(([heading, copy]) => (
                <section key={heading}>
                  <h2>{heading}</h2>
                  <p>{copy}</p>
                </section>
              ))}
            </div>
            <div className={s.legalActions}>
              <button type="button" onClick={close}>
                {tr('关闭', 'Close')}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  )
}

export function Mail() {
  return (
    <svg viewBox="0 0 20 20" shapeRendering="crispEdges" aria-hidden>
      <path
        fillRule="evenodd"
        d="M2 3H18V4H19V16H18V17H2V16H1V4H2Z
           M3 5H5V7H7V9H9V10H11V9H13V7H15V5H17V8H15V10H13V12H11V13H9V12H7V10H5V8H3Z"
      />
    </svg>
  )
}

export function Lock({ disabled = false }: { disabled?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden data-disabled={disabled}>
      <path fillRule="evenodd" d="M6 1h8v2h2v5h2v11H2V8h2V3h2zM7 4v4h6V4ZM9 11v5h2v-5Z" />
    </svg>
  )
}

export function EmailCode({
  english,
  disabled,
  code,
  change,
}: {
  english: boolean
  disabled: boolean
  code: string
  change: (value: string) => void
}) {
  return (
    <>
      {' '}
      <label className={s.label} htmlFor="code">
        {english ? 'Email code' : '六位验证码'}
      </label>
      <div className={s.digits}>
        <input
          id="code"
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          required
          value={code}
          disabled={disabled}
          onChange={(e) => {
            change(e.target.value.replace(/\D/g, ''))
          }}
        />
        {Array.from({ length: 6 }, (_, i) => (
          <span key={i} aria-hidden>
            {code[i]}
          </span>
        ))}
      </div>
    </>
  )
}
