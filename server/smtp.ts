import nodemailer from 'nodemailer'
import type { Mailbox } from '../shared/types'
import type { Mailer } from './mail'

type Env = Record<string, string | undefined>

/** A mailbox set in Netlify, for sites that do not use the one in the organiser area. */
export function mailerFromEnv(env: Env): Mailer | null {
  const address = env.SMTP_USER?.trim()
  return address && env.SMTP_PASS ? smtpMailer({ address, password: env.SMTP_PASS }, env) : null
}

/** Sends through any mailbox. A Gmail address needs only a Google "app password", not the normal one. */
export function smtpMailer({ address, password }: Mailbox, env: Env): Mailer {
  const host = env.SMTP_HOST?.trim() || 'smtp.gmail.com'
  const port = Number(env.SMTP_PORT) || 465
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    // Google shows app passwords in groups of four, and people paste the spaces.
    auth: { user: address, pass: host === 'smtp.gmail.com' ? password.replace(/\s+/g, '') : password },
    // An organiser is waiting for the answer, and Netlify stops a function after about ten seconds.
    dnsTimeout: 4000,
    connectionTimeout: 4000,
    greetingTimeout: 4000,
    socketTimeout: 8000,
  })
  return {
    inbox: address,
    async send(mail, fromName) {
      await transport.sendMail({
        from: { name: fromName, address: env.MAIL_FROM?.trim() || address },
        to: mail.to,
        replyTo: mail.replyTo,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
      })
    },
  }
}
