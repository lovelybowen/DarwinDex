import { createTransport } from 'nodemailer'
import { z } from 'zod'

export function loginMailer(audience: 'PLAYER' | 'ADMIN') {
  const transport = createTransport(z.url().parse(process.env[audience + '_SMTP_URL']))
  const from = z.email().parse(process.env[audience + '_MAIL_FROM'])
  return (message: { to: string; subject: string; text: string }) =>
    transport.sendMail({ from, ...message })
}
