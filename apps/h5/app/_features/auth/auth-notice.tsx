import { InlineError } from '../../_ui/inline-error'
import { Loading } from '../../_ui/loading'

export function AuthNotice({
  english,
  busy,
  notice,
  expired,
}: {
  english: boolean
  busy: boolean
  notice: string
  expired?: boolean
}) {
  const tr = (zh: string, en: string) => (english ? en : zh)
  const loading = busy ? <Loading placement="page">{tr('正在加载…', 'Loading…')}</Loading> : null
  if (!notice) return loading

  const messages: Record<string, string> = {
    session_expired: tr('登录已过期，请重新登录。', 'Your session expired. Please sign in again.'),
    invalid_email: tr('请输入有效的邮箱地址。', 'Enter a valid email address.'),
    invalid_request: tr('请检查输入后重试。', 'Check your entry and try again.'),
    wrong_code: tr('验证码错误，请重新输入。', 'Incorrect code. Try again.'),
    expired_code: tr('验证码已失效，请重新发送。', 'Code expired. Request a new one.'),
    not_admitted: tr(
      '未通过成年或地区准入核验，无法注册或扫描。',
      'You do not meet the eligibility requirements for registration or scanning.',
    ),
    rate_limited: tr('发送过于频繁，请稍后再试。', 'Too many requests. Try again in a minute.'),
  }
  return (
    <>
      {loading}
      <InlineError>
        {expired && notice !== 'expired_code' && <>{messages.expired_code} </>}
        {messages[notice] ??
          tr(
            '暂时无法完成操作，请检查网络后重试。',
            'Service unavailable. Check your connection and try again.',
          )}
      </InlineError>
    </>
  )
}
