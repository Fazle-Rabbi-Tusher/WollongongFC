import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router'
import { money, plural } from '../../shared/format'
import { priceAt } from '../../shared/fees'
import { FORMATION_IDS, FORMATIONS, LINE_NAMES, STARTERS } from '../../shared/formations'
import { canPay, waysToPay } from '../../shared/payment'
import type { Captain, MailLog, MailOutcome, Registration, RegistrationStatus, Settings } from '../../shared/types'
import { nameKey, type Errors } from '../../shared/validation'
import { Kit } from '../art/Kit'
import { CaptainFields } from '../components/CaptainFields'
import { CopyButton } from '../components/CopyButton'
import { KitPicker } from '../components/KitPicker'
import { SheetFields } from '../components/SheetFields'
import { nextOnEnter, TextInput } from '../components/TextInput'
import { ApiError, server } from '../lib/api'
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
          {settings.registrationOpen && open > 0 && (
            <CopyButton share label="Share sign-up link" text={`${server.origin}/register`} />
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
  const { settings, mailbox } = data
  const items = [
    !canPay(settings) && (
      <>
        <strong>Add your PayID or bank account.</strong> Until you do, captains are told it is coming.
      </>
    ),
    canPay(settings) && !settings.payIdName && (
      <>
        <strong>Add the account name.</strong> Captains check it against their bank before paying.
      </>
    ),
    !settings.contactEmail && !settings.contactInstagram && (
      <>
        <strong>Add a contact.</strong> Captains with a question have no way to reach you yet.
      </>
    ),
  ].filter(Boolean)
  if (!items.length && mailbox) return null
  return (
    <section className="to-do" aria-labelledby="to-do-title">
      <h2 id="to-do-title">To finish setting up</h2>
      <ul>
        {items.map((item, i) => (
          <li key={i}>
            <span>{item}</span> <Link to="/organiser/settings">Open settings</Link>
          </li>
        ))}
        {!mailbox && (
          <li>
            <span>
              <strong>Turn on email.</strong> Until you do, nobody is emailed when a team registers or when you mark it as paid.
            </span>{' '}
            <Link to="/organiser/settings/email">Set up email</Link>
          </li>
        )}
      </ul>
    </section>
  )
}

const entryLink = (team: Registration) => `${server.origin}/entry/${team.key}`

function paymentText(team: Registration, settings: Settings) {
  const first = team.captain.name.split(' ')[0]
  const amount = team.amountDue === null ? 'the entry fee' : money(team.amountDue)
  const { byPayId, byBank } = waysToPay(settings)
  const to = [byPayId && `PayID ${settings.payId}`, byBank && `BSB ${settings.bsb} account ${settings.accountNumber}`].filter(Boolean).join(' or ')
  const name = settings.payIdName && ` (${settings.payIdName})`
  return `Hi ${first}, to confirm ${team.sheet.teamName} for the ${settings.name}, please pay ${amount} to ${to}${name} with the reference ${team.reference}. Your entry: ${entryLink(team)}`
}

/** An email about this team that did not go through, and still matters. */
function lostEmail(status: RegistrationStatus, mail?: MailLog) {
  if (status === 'confirmed' && mail?.confirmed === 'failed') return 'The email to tell the captain they are in did not go through.'
  if (status === 'pending' && mail?.captain === 'failed') return 'The email with the payment details did not go through.'
  if (status === 'pending' && mail?.organisers === 'failed') return 'Your own email about this team did not go through.'
  return ''
}

interface TeamRowProps {
  team: Registration
  startOpen: boolean
  onEdit: () => void
}

function TeamRow({ team, startOpen, onEdit }: TeamRowProps) {
  const { data, send } = useOrganiser()
  const [open, setOpen] = useState(startOpen)
  const details = useId()
  const { sheet, captain, status } = team
  const change = (body: Partial<Registration>, done: string) => () => send('PATCH', `teams/${team.id}`, body, done)
  const markPaid = () =>
    send<Registration & { emailed?: MailOutcome }>('PATCH', `teams/${team.id}`, { status: 'confirmed' }, ({ emailed }) => {
      if (emailed === 'sent') return `${sheet.teamName} marked as paid. We emailed the captain.`
      return `${sheet.teamName} marked as paid. ${emailed ? 'The email to the captain did not go through.' : 'Let the captain know, as no email was sent.'}`
    })
  const mail = data.mail[team.id]
  const lost = lostEmail(status, mail)
  const told =
    status === 'confirmed' && mail?.confirmed === 'sent' ? 'that they are in' : status === 'pending' && mail?.captain === 'sent' ? 'how to pay' : ''
  const canEmail = status === 'confirmed' && data.mailbox !== null && captain.email !== '' && mail?.confirmed !== 'sent'
  const text = canPay(data.settings) ? paymentText(team, data.settings) : ''
  const inMatches = data.matches.some((match) => match.home.teamId === team.id || match.away.teamId === team.id)
  const leaving = inMatches ? ' Their matches stay until you change them.' : ''

  return (
    <li>
      <div className="team-row">
        <Kit kit={sheet.kit} small />
        <div className="team-row-who">
          <h3>{sheet.teamName}</h3>
          <p>{captain.name}</p>
          {lost && <p className="team-row-lost">Email did not go through</p>}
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
          {status === 'pending' && <ActionButton onAct={markPaid}>Mark as paid</ActionButton>}
          <button type="button" className="btn line small" aria-expanded={open} aria-controls={details} onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Details'}
          </button>
        </div>
      </div>
      {open && (
        <div className="team-more" id={details}>
          {lost && (
            <p className="form-problem">
              {lost} Check the address, and <Link to="/organiser/settings/email">your email set-up</Link>.
            </p>
          )}
          <Squad team={team} />
          <div className="team-tools">
            <p>
              Registered {registeredAt(team.createdAt)}. {team.agreed && 'The captain agreed to the terms and game rules. '}
              {status === 'confirmed' && team.confirmedAt && `Marked as paid ${registeredAt(team.confirmedAt)}.`}
              {told && ` We emailed the captain ${told}. If they cannot find it, ask them to look in spam.`}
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
                <CopyButton label="Copy the payment message" text={text} className="link" />
              </p>
            )}
            <NoteField team={team} />
            <div className="form-actions">
              <button type="button" className="btn small" onClick={onEdit}>
                Edit team
              </button>
              {canEmail && (
                <ActionButton
                  className="btn line small"
                  onAct={() => send('POST', `teams/${team.id}/email`, {}, `We emailed ${captain.name} that ${sheet.teamName} is in.`)}
                >
                  Email the captain they are in
                </ActionButton>
              )}
              <CopyButton link label="Copy captain’s link" text={entryLink(team)} />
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
