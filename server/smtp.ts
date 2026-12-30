import nodemailer from 'nodemailer'
import type { Mailer } from './mail'

/**
 * Sends through any mailbox. A Gmail address needs only SMTP_USER and
 * SMTP_PASS, where the password is a Google "app password".
 */
export function smtpMailer(env: Record<string, string | undefined>): Mailer | null {
  const host = env.SMTP_HOST?.trim() || 'smtp.gmail.com'
  const user = env.SMTP_USER?.trim()
  // Google shows app passwords in groups of four, and people paste the spaces.
  const pass = host === 'smtp.gmail.com' ? env.SMTP_PASS?.replace(/\s+/g, '') : env.SMTP_PASS
  if (!user || !pass) return null
  const port = Number(env.SMTP_PORT) || 465
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 12000,
  })
  return {
    inbox: user,
    async send(mail, fromName) {
      await transport.sendMail({
        from: { name: fromName, address: env.MAIL_FROM?.trim() || user },
        to: mail.to,
        replyTo: mail.replyTo,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      })
    },
  }
}
