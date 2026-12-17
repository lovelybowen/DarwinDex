import { useEffect, useRef, useState } from 'react'
import s from './sign-in.module.css'

type Translate = (zh: string, en: string) => string

export function Policy({ tr, privacyOnly = false }: { tr: Translate; privacyOnly?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLAnchorElement | null>(null)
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
      panel.querySelector('div')!.scrollTop = 0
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
            'Your saved cards and original photos stay together until you delete the card or your account. Discarding a pending card removes the observation, photo and location.',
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
  return (
    <>
      <nav className={s.policies}>
        <a href="#privacy" onClick={(e) => (trigger.current = e.currentTarget)}>
          {tr('隐私政策', 'Privacy Policy')}
        </a>
        {!privacyOnly && (
          <>
            <i aria-hidden />
            <a href="#terms" onClick={(e) => (trigger.current = e.currentTarget)}>
              {tr('用户协议', 'Terms of Use')}
            </a>
          </>
        )}
      </nav>
      <dialog
        ref={dialog}
        aria-labelledby="policy-title"
        className={s.legal}
        onCancel={(e) => {
          e.preventDefault()
          close()
        }}
      >
        <div tabIndex={0}>
          <small>{tr('草案 · 供评审', 'DRAFT · FOR REVIEW')}</small>
          <h1 id="policy-title">
            {privacy ? tr('隐私政策', 'Privacy Policy') : tr('用户协议', 'Terms of Use')}
          </h1>
          {sections.map(([heading, copy]) => (
            <section key={heading}>
              <h2>{heading}</h2>
              <p>{copy}</p>
            </section>
          ))}
        </div>
        <button type="button" onClick={close}>
          {tr('返回登录', 'Back to sign in')}
        </button>
      </dialog>
    </>
  )
}
export function Fox({ label }: { label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 20 18" width="80" shapeRendering="crispEdges">
      <path fill="var(--edge)" d="M1 0h3v2h2v2h8V2h2V0h3v9h1v4h-3v2h-4v2H7v-2H3v-2H0V9h1z" />
      <path fill="var(--brand-orange)" d="M2 2h2v2h2v1h8V4h2V2h2v8h1v2h-4v2H5v-2H1v-2h1z" />
      <path fill="var(--speech)" d="M1 10h4v2h3v-1h4v1h3v-2h4v2h-3v2h-4v2H8v-2H4v-2H1z" />
      <path fill="var(--edge)" d="M5 8h2v3H5zM13 8h2v3h-2zM9 12h2v2H9z" />
    </svg>
  )
}

export function Mail() {
  return (
    <svg viewBox="0 0 20 20" aria-hidden>
      <path fillRule="evenodd" d="M1 3H19V17H1ZM3 5L10 11L17 5H14L10 8L6 5Z" />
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
