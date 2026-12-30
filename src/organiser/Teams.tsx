import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { money, plural } from '../../shared/format'
import { priceAt } from '../../shared/fees'
import { FORMATION_IDS, FORMATIONS, LINE_NAMES, STARTERS } from '../../shared/formations'
import type { Captain, Registration, RegistrationStatus, Settings } from '../../shared/types'
import { nameKey, type Errors } from '../../shared/validation'
import { Kit } from '../art/Kit'
import { CaptainFields } from '../components/CaptainFields'
import { KitPicker } from '../components/KitPicker'
import { SheetFields } from '../components/SheetFields'
import { nextOnEnter, TextInput } from '../components/TextInput'
import { ApiError } from '../lib/api'
import { copyText } from '../lib/browser'
import { emptyDraft, toDraft } from '../lib/draft'
import { ActionButton } from './ActionButton'
import { useOrganiser } from './context'
import { download, registeredAt, squadsCsv } from './csv'

const SECTIONS: { status: RegistrationStatus; title: string }[] = [
  { status: 'pending', title: 'Waiting for payment' },
  { status: 'confirmed', title: 'Paid' },
  { status: 'withdrawn', title: 'Withdrawn' },
]

export function Teams() {
  const { data } = useOrganiser()
  const { teams, settings } = data
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [justAdded, setJustAdded] = useState('')
  const edited = teams.find((team) => team.id === editing)
  if (edited || editing === 'new') {
    return (
      <TeamEditor
        key={editing}
        team={edited ?? null}
        onClose={(saved) => {
          if (saved && editing === 'new') setJustAdded(saved.id)
          setEditing(null)
        }}
      />
    )
  }

  const count = (status: RegistrationStatus) => teams.filter((team) => team.status === status).length
  const total = (status: RegistrationStatus) =>
    teams.filter((team) => team.status === status).reduce((sum, team) => sum + (team.amountDue ?? 0), 0)
  const open = Math.max(0, settings.maxTeams - count('confirmed') - count('pending'))

  return (
    <>
      <ToDo />
      <div className="desk-head">
        <h1 className="title">Teams</h1>
        <div className="form-actions">
          <button type="button" className="btn small" onClick={() => setEditing('new')}>
            Add a team
          </button>
          {teams.length > 0 && (
            <button type="button" className="btn line small" onClick={() => download('teams.csv', squadsCsv(teams))}>
              Download spreadsheet
            </button>
          )}
        </div>
      </div>
      <dl className="tally">
        <div>
          <dt>Paid</dt>
          <dd>{count('confirmed')}</dd>
          <dd className="tally-more">{money(total('confirmed'))} in</dd>
        </div>
        <div>
          <dt>Waiting</dt>
          <dd>{count('pending')}</dd>
          <dd className="tally-more">{money(total('pending'))} to come</dd>
        </div>
        <div>
          <dt>Open</dt>
          <dd>{open}</dd>
          <dd className="tally-more">of {settings.maxTeams} places</dd>
        </div>
      </dl>
      {!teams.length && <p className="message">No teams yet. They show up here as soon as a captain registers.</p>}
      {SECTIONS.map(({ status, title }) => {
        const list = teams.filter((team) => team.status === status)
        if (!list.length) return null
        return (
          <section key={status} aria-label={title}>
            <h2 className="subtitle">{title}</h2>
            <ul className="team-list">
              {list.map((team) => (
                <TeamRow key={team.id} team={team} startOpen={team.id === justAdded} onEdit={() => setEditing(team.id)} />
              ))}
            </ul>
          </section>
        )
      })}
    </>
  )
}

/** What still needs setting up before captains can pay without any help. */
function ToDo() {
  const { data } = useOrganiser()
  const { settings, emailOn } = data
  const items = [
    !settings.payId && (
      <>
        <strong>Add your PayID.</strong> Until you do, captains are told it is coming.
      </>
    ),
    settings.payId && !settings.payIdName && (
      <>
        <strong>Add the account name on your PayID.</strong> Captains check it against their bank before paying.
      </>
    ),
    !settings.contactEmail && !settings.contactInstagram && (
      <>
        <strong>Add a contact.</strong> Captains with a question have no way to reach you yet.
      </>
    ),
  ].filter(Boolean)
  if (!items.length && emailOn) return null
  return (
    <section className="to-do" aria-labelledby="to-do-title">
      <h2 id="to-do-title">To finish setting up</h2>
      <ul>
        {items.map((item, i) => (
          <li key={i}>
            <span>{item}</span> <Link to="/organiser/settings">Open settings</Link>
          </li>
        ))}
        {!emailOn && (
          <li>
            <span>
              <strong>Email is off.</strong> New teams only show here until SMTP_USER and SMTP_PASS are set in Netlify. The README has the
              steps.
            </span>
          </li>
        )}
      </ul>
    </section>
  )
}

const entryLink = (team: Registration) => `${location.origin}/entry/${team.key}`

function paymentText(team: Registration, settings: Settings) {
  const first = team.captain.name.split(' ')[0]
  const amount = team.amountDue === null ? 'the entry fee' : money(team.amountDue)
  const to = settings.payIdName ? `${settings.payId} (${settings.payIdName})` : settings.payId
  return `Hi ${first}, to confirm ${team.sheet.teamName} for the ${settings.name}, please pay ${amount} to PayID ${to} with the reference ${team.reference}. Your entry: ${entryLink(team)}`
}

interface TeamRowProps {
  team: Registration
  startOpen: boolean
  onEdit: () => void
}

function TeamRow({ team, startOpen, onEdit }: TeamRowProps) {
  const { data, send, say } = useOrganiser()
  const [open, setOpen] = useState(startOpen)
  const details = useId()
  const { sheet, captain, status } = team
  const change = (body: Partial<Registration>, done: string) => () => send('PATCH', `teams/${team.id}`, body, done)
  const mailFailed = data.mail[team.id]?.captain === 'failed' || data.mail[team.id]?.organisers === 'failed'
  const text = data.settings.payId ? paymentText(team, data.settings) : ''
  const inMatches = data.matches.some((match) => match.home.teamId === team.id || match.away.teamId === team.id)
  const leaving = inMatches ? ' Their matches stay until you change them.' : ''

  return (
    <li>
      <div className="team-row">
        <Kit kit={sheet.kit} small />
        <div className="team-row-who">
          <h3>{sheet.teamName}</h3>
          <p>{captain.name}</p>
        </div>
        <p className="team-row-reach">
          {captain.mobile && <a href={`tel:${captain.mobile.replace(/\s/g, '')}`}>{captain.mobile}</a>}
          {captain.email && <a href={`mailto:${captain.email}`}>{captain.email}</a>}
          {!captain.mobile && !captain.email && 'No contact details yet'}
        </p>
        <p className="team-row-owes">
          <strong>{team.amountDue === null ? 'No amount' : money(team.amountDue)}</strong>
          <span>{team.reference}</span>
        </p>
        <div className="team-row-act">
          {status === 'pending' && (
            <ActionButton
              onAct={change({ status: 'confirmed' }, `${sheet.teamName} marked as paid.${data.emailOn && captain.email ? ' We emailed the captain.' : ''}`)}
            >
              Mark as paid
            </ActionButton>
          )}
          <button type="button" className="btn line small" aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Details'}
          </button>
        </div>
      </div>
      {open && (
        <div className="team-more" id={details}>
          {mailFailed && (
            <p className="form-problem">An email about this team did not go through. Check the captain&rsquo;s address, and your email setup.</p>
          )}
          <Squad team={team} />
          <div className="team-tools">
            <p>
              Registered {registeredAt(team.createdAt)}.{' '}
              {status === 'confirmed' && team.confirmedAt && `Marked as paid ${registeredAt(team.confirmedAt)}.`}
            </p>
            {status === 'pending' && text && (
              <p className="team-links">
                {captain.mobile && (
                  <a href={`sms:${captain.mobile.replace(/\s/g, '')}?&body=${encodeURIComponent(text)}`}>Text the payment details</a>
                )}
                {captain.email && (
                  <a href={`mailto:${captain.email}?subject=${encodeURIComponent(`${sheet.teamName}: how to pay`)}&body=${encodeURIComponent(text)}`}>
                    Email the payment details
                  </a>
                )}
                <button type="button" className="link" onClick={async () => say((await copyText(text)) ? 'Payment message copied.' : text)}>
                  Copy the payment message
                </button>
              </p>
            )}
            <NoteField team={team} />
            <div className="form-actions">
              <button type="button" className="btn small" onClick={onEdit}>
                Edit team
              </button>
              <button
                type="button"
                className="btn line small"
                onClick={async () => say((await copyText(entryLink(team))) ? 'Captain’s link copied.' : entryLink(team))}
              >
                Copy captain&rsquo;s link
              </button>
              {status === 'confirmed' && (
                <ActionButton className="btn line small" onAct={change({ status: 'pending' }, `${sheet.teamName} is waiting for payment again.`)}>
                  Not paid after all
                </ActionButton>
              )}
              {status !== 'withdrawn' ? (
                <ActionButton
                  className="btn line small"
                  confirm={{ question: `Withdraw ${sheet.teamName}? This frees their place.${leaving}`, yes: 'Withdraw' }}
                  onAct={change({ status: 'withdrawn' }, `${sheet.teamName} has been withdrawn.`)}
                >
                  Withdraw
                </ActionButton>
              ) : (
                <ActionButton className="btn line small" onAct={change({ status: 'pending' }, `${sheet.teamName} is back in.`)}>
                  Bring back
                </ActionButton>
              )}
              <ActionButton
                className="btn line small bad"
                confirm={{ question: `Delete ${sheet.teamName} and all their details for good?${leaving}`, yes: 'Delete' }}
                onAct={() => send('DELETE', `teams/${team.id}`, undefined, `${sheet.teamName} deleted.`)}
              >
                Delete
              </ActionButton>
            </div>
          </div>
        </div>
      )}
    </li>
  )
}

function Squad({ team: { sheet, captain } }: { team: Registration }) {
  const { spots } = FORMATIONS[sheet.formation]
  const mark = (name: string) => (nameKey(name) === nameKey(captain.name) ? ' (captain)' : '')
  return (
    <table className="squad-table">
      <caption className="visually-hidden">{sheet.teamName} squad</caption>
      <tbody>
        {sheet.starters.map((player, i) => (
          <tr key={i}>
            <td className="num">{player?.number}</td>
            <th scope="row">{player ? player.name + mark(player.name) : 'No name'}</th>
            <td>{spots[i]!.name}</td>
          </tr>
        ))}
        {sheet.subs.map((player, i) => (
          <tr key={`sub${i}`}>
            <td className="num">{player.number}</td>
            <th scope="row">{player.name + mark(player.name)}</th>
            <td>Sub, {LINE_NAMES[player.line].toLowerCase()}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function NoteField({ team }: { team: Registration }) {
  const { send } = useOrganiser()
  const [note, setNote] = useState(team.note)
  const id = useId()
  return (
    <div className="field-row">
      <label htmlFor={id}>Note, only organisers see this</label>
      <textarea id={id} rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      {note.trim() !== team.note && (
        <ActionButton className="btn small note-save" onAct={() => send('PATCH', `teams/${team.id}`, { note }, 'Note saved.')}>
          Save note
        </ActionButton>
      )}
    </div>
  )
}

interface TeamEditorProps {
  /** Null adds a new team. */
  team: Registration | null
  onClose: (saved?: Registration) => void
}

/** The whole registration, open for changes. */
function TeamEditor({ team, onClose }: TeamEditorProps) {
  const { data, send } = useOrganiser()
  const { settings } = data
  const bench = Math.max(0, settings.squadMax - STARTERS)
  const [captain, setCaptain] = useState<Captain>(team?.captain ?? { name: '', email: '', mobile: '' })
  const [amount, setAmount] = useState(() => String((team ? team.amountDue : priceAt(settings, new Date()).amount) ?? ''))
  const [draft, setDraft] = useState(() => (team ? toDraft(team.sheet, bench) : emptyDraft(FORMATION_IDS[0]!, bench)))
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const named = [...draft.starters, ...draft.subs].filter((row) => row.name.trim()).length

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setErrors({})
    const body = { captain, sheet: draft, amountDue: amount }
    try {
      onClose(
        team
          ? await send<Registration>('PATCH', `teams/${team.id}`, body, `${draft.teamName} saved.`)
          : await send<Registration>('POST', 'teams', body, `${draft.teamName} added. Send the captain their link so they can finish the entry.`),
      )
    } catch (error) {
      if (error instanceof ApiError) setErrors(error.fields)
      setBusy(false)
      setTimeout(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
    }
  }

  /** Typing in a field takes its error away. */
  const edited = ({ target }: React.FormEvent) => {
    const { [(target as HTMLInputElement).name]: gone, ...others } = errors
    if (gone) setErrors(others)
  }

  return (
    <form ref={form} className="sheet-form team-editor" onSubmit={save} onInput={edited} onKeyDown={nextOnEnter} noValidate>
      <section className="form-block">
        <h1 className="title">{team ? 'Edit team' : 'Add a team'}</h1>
        {!team && <p>You only need a team name and a captain. The captain can fill in the rest from their own link.</p>}
        <TextInput
          name="teamName"
          label="Team name"
          value={draft.teamName}
          onChange={(teamName) => setDraft({ ...draft, teamName })}
          error={errors.teamName}
          autoComplete="off"
        />
        <TextInput name="amountDue" label="Amount due, in dollars" inputMode="decimal" value={amount} onChange={setAmount} error={errors.amountDue} autoComplete="off" />
      </section>
      <section className="form-block" aria-labelledby="captain-title">
        <h2 id="captain-title" className="subtitle">
          Captain
        </h2>
        <CaptainFields captain={captain} onChange={setCaptain} errors={errors} />
      </section>
      <SheetFields draft={draft} onChange={setDraft} errors={errors} captain={captain.name} />
      <section className="form-block" aria-labelledby="shirt-title">
        <h2 id="shirt-title" className="subtitle">
          Shirt
        </h2>
        <KitPicker kit={draft.kit} onChange={(kit) => setDraft({ ...draft, kit })} />
      </section>
      <div className="form-block">
        {named < settings.squadMin && (
          <p className="field-hint">
            {named ? `This squad has ${plural(named, 'player')}.` : 'This squad is empty.'} Captains need {settings.squadMin}, but you can save it
            as it is.
          </p>
        )}
        {errors.squad && <p className="form-problem">{errors.squad}</p>}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Saving' : team ? 'Save team' : 'Add team'}
          </button>
          <button type="button" className="btn line" onClick={() => onClose()}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  )
}
