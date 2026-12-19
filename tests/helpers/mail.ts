import assert from 'node:assert/strict'

export function playerCode(email: string, language = 'en') {
  return mailCode(email, language === 'en' ? 'DarwinDex sign-in code' : 'DarwinDex 玩家登录验证码')
}

export function adminCode(email: string, language = 'en') {
  return mailCode(
    email,
    language === 'en' ? 'DarwinDex admin sign-in code' : 'DarwinDex 管理员登录验证码',
  )
}

async function mailCode(email: string, subject: string) {
  const port = process.env.PLAYER_SMTP_URL === 'smtp://127.0.0.1:56426' ? 56425 : 56325
  const response = await fetch(
    `http://127.0.0.1:${port}/api/v1/search?query=` + encodeURIComponent('to:' + email),
  )
  const { messages } = await response.json()
  const latest = messages[0]
  assert.equal(latest?.To[0].Address, email)
  assert.equal(latest.Subject, subject)
  const code = latest.Snippet.match(/\b\d{6}\b/)?.[0]
  assert.ok(code)
  return code as string
}

export function deletionCode(email: string, language = 'en') {
  return mailCode(
    email,
    language === 'en' ? 'DarwinDex account deletion code' : 'DarwinDex 注销玩家账号验证码',
  )
}
