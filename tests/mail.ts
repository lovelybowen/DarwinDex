import assert from 'node:assert/strict'

export async function playerCode(email: string, language = 'en') {
  const port = process.env.PLAYER_SMTP_URL === 'smtp://127.0.0.1:56426' ? 56425 : 56325
  const response = await fetch(
    `http://127.0.0.1:${port}/api/v1/search?query=` + encodeURIComponent('to:' + email),
  )
  const { messages } = await response.json()
  const latest = messages[0]
  assert.equal(latest?.To[0].Address, email)
  assert.equal(latest.Subject, language === 'en' ? 'DarwinDex sign-in code' : 'DarwinDex 玩家登录验证码')
  const code = latest.Snippet.match(/\b\d{6}\b/)?.[0]
  assert.ok(code)
  return code as string
}
