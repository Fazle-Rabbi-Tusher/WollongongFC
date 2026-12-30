import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { validateMailbox, type Errors } from '../../shared/validation'
import { TextInput } from '../components/TextInput'
import { ApiError } from '../lib/api'
import { ActionButton } from './ActionButton'
import { useOrganiser } from './context'

/** Turns on the site's email with a Gmail account, one step at a time. */
export function EmailSetup() {
  const { mailbox } = useOrganiser().data
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])
  return (
    <div className="email-setup">
      <div className="desk-head">
        <h1 className="title">Email</h1>
        <Link to="/organiser/settings">Back to settings</Link>
      </div>
      {mailbox ? <EmailOn {...mailbox} /> : <EmailOff />}
    </div>
  )
}

function EmailOn({ address, setInNetlify }: { address: string; setInNetlify: boolean }) {
  const { data, send } = useOrganiser()
  return (
    <>
      <p>
        <strong>Email is on.</strong> It is sent from {address}.
      </p>
      <ul className="email-list">
        <li>Captains are emailed how to pay when they register.</li>
        <li>Captains are emailed that they are in when you mark them as paid.</li>
        <li>
          New teams are emailed to {data.settings.alertEmails || address}. <Link to="/organiser/settings">Change that in Settings</Link>
        </li>
      </ul>
      <div className="form-actions">
        <ActionButton
          onAct={() => send<{ to: string[] }>('POST', 'test-email', {}, ({ to }) => `Test sent to ${to.join(', ')}. If it is not there, look in spam.`)}
        >
          Send a test
        </ActionButton>
        {!setInNetlify && (
          <ActionButton
            className="btn line small"
            confirm={{ question: 'Turn email off? Captains will not hear from the site.', yes: 'Turn off' }}
            onAct={() => send('DELETE', 'mailbox', undefined, 'Email is off. You can delete the app password in Google too.')}
          >
            Turn off email
          </ActionButton>
        )}
      </div>
      {setInNetlify && <p className="field-hint">This was set up in Netlify, so it can only be changed there.</p>}
    </>
  )
}

function EmailOff() {
  const { send } = useOrganiser()
  const [address, setAddress] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)

  const show = (found: Errors) => {
    setErrors(found)
    setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
  }

  async function turnOn(event: React.FormEvent) {
    event.preventDefault()
    const checked = validateMailbox({ address, password })
    if (!checked.ok) return show(checked.errors)
    setBusy(true)
    setErrors({})
    try {
      await send<{ to: string[] }>(
        'PUT',
        'mailbox',
        checked.value,
        ({ to }) => `Email is on. We sent a test to ${to.join(', ')}. If it is not there, look in spam.`,
      )
    } catch (error) {
      setBusy(false)
      if (error instanceof ApiError) show(error.fields)
    }
  }

  return (
    <>
      <p>The site can email people by itself, from a Gmail account you choose:</p>
      <ul className="email-list">
        <li>Captains are emailed how to pay when they register.</li>
        <li>Captains are emailed that they are in when you mark them as paid.</li>
        <li>You are emailed each new team.</li>
      </ul>
      <form ref={form} onSubmit={turnOn} noValidate>
        <ol className="steps">
          <li>
            <div>
              <h2>Choose a Gmail account</h2>
              <p>Captains see this address and can reply to it. One made just for the cup is best.</p>
            </div>
          </li>
          <li>
            <div>
              <h2>Turn on 2-Step Verification</h2>
              <p>
                Skip this if it is already on. Open{' '}
                <a href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">
                  your Google security page
                </a>{' '}
                in that account, and choose 2-Step Verification.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h2>Create an app password</h2>
              <p>
                Open{' '}
                <a href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">
                  Google app passwords
                </a>{' '}
                in the same account. Type any name, then create it. Google shows you 16 letters. Copy them.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h2>Enter both here</h2>
              <TextInput
                name="gmail"
                label="Gmail address"
                type="email"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                value={address}
                onChange={(value) => {
                  setAddress(value)
                  setErrors({})
                }}
                error={errors.address}
              />
              {/* Shown as typed. As a password field, phones offer to save it over the organiser password. */}
              <TextInput
                name="appPassword"
                label="App password"
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={password}
                onChange={(value) => {
                  setPassword(value)
                  setErrors({})
                }}
                error={errors.password}
                hint="The 16 letters from Google. Your normal Gmail password does not work here."
              />
              <button type="submit" className="btn" disabled={busy}>
                {busy ? 'Sending a test' : 'Turn on email'}
              </button>
              <p className="field-hint">
                We send you a test first. After that, the site never shows this password again. Delete it in Google at any time to cut the
                site off.
              </p>
            </div>
          </li>
        </ol>
      </form>
    </>
  )
}
