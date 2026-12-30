import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { Settings } from '../../shared/types'
import type { Errors } from '../../shared/validation'
import { TextInput } from '../components/TextInput'
import { ApiError } from '../lib/api'
import { ActionButton } from './ActionButton'
import { useOrganiser } from './context'

type Edits = Partial<Record<keyof Settings, string | boolean>>

export function SettingsForm() {
  const { data, send } = useOrganiser()
  const { settings, emailOn } = data
  const [edits, setEdits] = useState<Edits>({})
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const changed = Object.keys(edits).length > 0

  const edit = (key: keyof Settings, value: string | boolean) => {
    const same = value === (typeof value === 'boolean' ? settings[key] : String(settings[key] ?? ''))
    const { [key]: _old, ...rest } = edits
    setEdits(same ? rest : { ...rest, [key]: value })
    if (errors[key]) setErrors(({ [key]: _gone, ...others }) => others)
  }
  const field = (key: keyof Settings) => ({
    name: key,
    value: String(edits[key] ?? settings[key] ?? ''),
    onChange: (value: string) => edit(key, value),
    error: errors[key],
    autoComplete: 'off',
  })

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    try {
      await send('PUT', 'settings', edits, 'Settings saved.')
      setEdits({})
      setErrors({})
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
    }
    setBusy(false)
  }

  return (
    <form ref={form} className="settings" onSubmit={save} noValidate>
      <div className="desk-head">
        <h1 className="title">Settings</h1>
        <p>
          Groups, matches and knockouts are on the <Link to="/organiser/draw">Draw</Link> tab.
        </p>
      </div>

      <Block title="Payment" note="Changing a price does not change what registered teams already owe.">
        <TextInput {...field('payId')} label="PayID" hint="Captains see this as soon as they register. It is never on the public pages." />
        <TextInput {...field('payIdName')} label="Account name" hint="Exactly as banks show it for your PayID, so captains can check before they pay." />
        <TextInput {...field('earlyFee')} label="Early price, in dollars" inputMode="decimal" hint="Leave empty for one price all the way through." />
        <TextInput {...field('earlyUntil')} label="Last day of the early price" type="date" />
        <TextInput {...field('fee')} label="Price after that, in dollars" inputMode="decimal" />
      </Block>

      <Block title="Registration">
        <label className="check">
          <input
            type="checkbox"
            checked={Boolean(edits.registrationOpen ?? settings.registrationOpen)}
            onChange={(event) => edit('registrationOpen', event.target.checked)}
          />
          Teams can register
        </label>
        <TextInput {...field('maxTeams')} label="Places for teams" inputMode="numeric" />
        <TextInput {...field('squadMin')} label="Fewest players a captain must name" inputMode="numeric" />
        <TextInput {...field('squadMax')} label="Most players in a squad" inputMode="numeric" />
      </Block>

      <Block title="Event">
        <TextInput {...field('name')} label="Tournament name" />
        <TextInput {...field('shortName')} label="Short name" hint={`Starts every payment reference, like ${settings.shortName}-7K2M.`} />
        <TextInput {...field('date')} label="Date" type="date" />
        <TextInput {...field('startTime')} label="Start" type="time" />
        <TextInput {...field('endTime')} label="Finish" type="time" />
        <TextInput {...field('venue')} label="Venue" />
        <TextInput {...field('prizeWinner')} label="Prize for the winners, in dollars" inputMode="decimal" />
        <TextInput {...field('prizeRunnerUp')} label="Prize for the runners-up, in dollars" inputMode="decimal" />
        <TextInput {...field('prizeNote')} label="Note on the prizes" hint="Goes with the * beside each prize. Leave it empty and the * goes too." />
        <div className="field-row wide">
          <label htmlFor="info">About the day</label>
          <textarea id="info" rows={5} value={String(edits.info ?? settings.info)} onChange={(event) => edit('info', event.target.value)} aria-describedby="info-hint" />
          <p className="field-hint" id="info-hint">
            Shows near the end of the home page, first paragraph larger. Good for food, parking, rules and what to bring. Leave an empty
            line between paragraphs.
          </p>
          {errors.info && <p className="field-error">{errors.info}</p>}
        </div>
      </Block>

      <Block title="Contact" note="Both show on the public site.">
        <TextInput {...field('contactInstagram')} label="Instagram handle" autoCapitalize="none" spellCheck={false} />
        <TextInput {...field('contactEmail')} label="Email" type="email" />
      </Block>

      <Block
        title="Email alerts"
        note={
          emailOn
            ? 'Email is on. You get a message for every new team, and captains get their payment details.'
            : 'Email is off. To turn it on, set SMTP_USER and SMTP_PASS in Netlify. The README has the steps.'
        }
      >
        <TextInput {...field('alertEmails')} label="Send new teams to" hint="Separate several addresses with commas. Leave it empty to use the mailbox that sends them." />
        {emailOn && (
          <ActionButton className="btn line small" disabled={changed} onAct={() => send('POST', 'test-email', {}, 'Test sent. Check your inbox.')}>
            Send a test
          </ActionButton>
        )}
      </Block>

      {changed && (
        <div className="save-bar on-dark">
          <button type="submit" className="btn light" disabled={busy}>
            {busy ? 'Saving' : 'Save settings'}
          </button>
          <button
            type="button"
            className="btn line"
            onClick={() => {
              setEdits({})
              setErrors({})
            }}
          >
            Undo changes
          </button>
        </div>
      )}
    </form>
  )
}

function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <fieldset className="settings-block">
      <legend className="subtitle">{title}</legend>
      {note && <p className="settings-note">{note}</p>}
      <div className="settings-fields">{children}</div>
    </fieldset>
  )
}
