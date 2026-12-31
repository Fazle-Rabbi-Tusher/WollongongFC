import { useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { STAT_NAMES, STATS } from '../../shared/stats'
import type { Settings, StatId } from '../../shared/types'
import type { Errors } from '../../shared/validation'
import { FieldError, TextInput } from '../components/TextInput'
import { ApiError } from '../lib/api'
import { useOrganiser } from './context'

type Edit = string | boolean | StatId[]
type Edits = Partial<Record<keyof Settings, Edit>>

export function SettingsForm() {
  const { data, send } = useOrganiser()
  const { settings, mailbox } = data
  const [edits, setEdits] = useState<Edits>({})
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const changed = Object.keys(edits).length > 0

  const edit = (key: keyof Settings, value: Edit) => {
    const same = String(value) === String(settings[key] ?? '')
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

  const stats = (edits.stats as StatId[] | undefined) ?? settings.stats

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

      <Block
        title="Payment"
        note="Fill in a PayID, a bank account, or both. Captains see whatever you fill in as soon as they register. It is never on the public pages."
      >
        <TextInput {...field('payId')} label="PayID" />
        <TextInput {...field('bsb')} label="BSB" inputMode="numeric" />
        <TextInput {...field('accountNumber')} label="Account number" inputMode="numeric" />
        <TextInput {...field('payIdName')} label="Account name" hint="Exactly as banks show it, so captains can check before they pay." />
      </Block>

      <Block title="Price" note="Changing a price does not change what registered teams already owe.">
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
        <LongText {...field('info')} label="About the day" rows={5}>
          Shows near the end of the home page, first paragraph larger. Good for food, parking and what to bring. Leave an empty line
          between paragraphs.
        </LongText>
      </Block>

      <Block
        title="Stats"
        note="Choose what the Stats page shows. Clean sheets and team goals count themselves. For the others, choose the players on the Matches tab. It only asks for what is ticked here."
      >
        <div className="checks">
          {STATS.map((stat) => (
            <label className="check" key={stat}>
              <input
                type="checkbox"
                checked={stats.includes(stat)}
                onChange={({ target }) => edit('stats', STATS.filter((other) => (other === stat ? target.checked : stats.includes(other))))}
              />
              {STAT_NAMES[stat]}
            </label>
          ))}
        </div>
      </Block>

      <Block title="Contact" note="Both show on the public site.">
        <TextInput {...field('contactInstagram')} label="Instagram handle" autoCapitalize="none" spellCheck={false} />
        <TextInput {...field('contactEmail')} label="Email" type="email" />
      </Block>

      <Block title="Game rules">
        <LongText {...field('rules')} label="Your rules" rows={14}>
          On <Link to="/rules">their own page</Link>, behind the Game rules button. Captains have to tick that their team agrees to them. The page
          says “Coming soon” while this is empty. Start a line with # for a heading, and give each rule a line of its own. The “no studs” sign
          stays up, there and on the home page, while a rule says no studs.
        </LongText>
      </Block>

      <Block title="Terms and conditions">
        <LongText {...field('terms')} label="Your terms" rows={14}>
          On <Link to="/terms">their own page</Link>, linked at the bottom of every page. Captains have to tick that their team agrees to them.
          Leave this empty to take the page away.
        </LongText>
      </Block>

      <Block
        title="Email"
        note={
          mailbox
            ? `Email is on, sent from ${mailbox.address}.`
            : 'Email is off. Turn it on, and captains are emailed how to pay when they register, and that they are in when you mark them as paid.'
        }
      >
        {mailbox && (
          <TextInput {...field('alertEmails')} label="Send new teams to" hint={`Separate several addresses with commas. Leave it empty to use ${mailbox.address}.`} />
        )}
        <Link to="/organiser/settings/email" className="btn line small">
          {mailbox ? 'Test or turn off email' : 'Set up email'}
        </Link>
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

interface LongTextProps {
  name: string
  label: string
  rows: number
  value: string
  onChange: (value: string) => void
  error?: string
  /** The hint under the box. */
  children: ReactNode
}

function LongText({ name, label, rows, value, onChange, error, children }: LongTextProps) {
  return (
    <div className="field-row wide">
      <label htmlFor={name}>{label}</label>
      <textarea
        id={name}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-hint ${name}-error` : `${name}-hint`}
      />
      <p className="field-hint" id={`${name}-hint`}>
        {children}
      </p>
      <FieldError name={name} error={error} />
    </div>
  )
}
