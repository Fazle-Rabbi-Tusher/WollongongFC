import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { addDays, formatDate, formatTime, money } from '../../shared/format'
import { FORMATIONS, STARTERS } from '../../shared/formations'
import { waysToPay } from '../../shared/payment'
import type { Captain, Entry as EntryData, TeamSheet } from '../../shared/types'
import { nameKey, validateRegistration, type Errors } from '../../shared/validation'
import { Field } from '../art/Field'
import { keeperKit } from '../art/kits'
import { Contact } from '../components/Contact'
import { CopyButton } from '../components/CopyButton'
import { PageTop } from '../components/Frame'
import { KitPicker } from '../components/KitPicker'
import { Marker } from '../components/Marker'
import { SheetFields } from '../components/SheetFields'
import { CaptainFields } from '../components/CaptainFields'
import { nextOnEnter } from '../components/TextInput'
import { api, ApiError, message, server } from '../lib/api'
import { ownEntry } from '../lib/browser'
import { toDraft } from '../lib/draft'
import { useTitle, useTournament } from '../lib/tournament'
import './entry.css'

/** A captain's private page: how to pay, where the entry stands, and the team sheet. */
export function Entry() {
  useTitle('Your entry')
  const { key = '' } = useParams()
  const fresh = (useLocation().state as { fresh?: boolean } | null)?.fresh === true
  const { settings } = useTournament()
  const [entry, setEntry] = useState<EntryData | null>(null)
  const [problem, setProblem] = useState<{ text: string; wrongLink: boolean } | null>(null)

  const load = useCallback(async () => {
    try {
      const next = await api<EntryData>('GET', `entry/${encodeURIComponent(key)}`)
      setEntry(next)
      setProblem(null)
      if (next.status === 'withdrawn') ownEntry.clear()
      else ownEntry.write(key)
    } catch (error) {
      const wrongLink = error instanceof ApiError && error.status === 404
      if (wrongLink && ownEntry.read() === key) ownEntry.clear()
      setProblem({ text: message(error), wrongLink })
    }
  }, [key])

  // Coming back from the banking app is when a captain wants to see news.
  useEffect(() => {
    void load()
    const onShow = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [load])

  if (!entry) {
    return (
      <>
        <PageTop title="Your entry" />
        <main id="main" className="section wrap">
          {problem && (
            <div className="load-failed">
              <p className="message">
                {problem.text} {problem.wrongLink && 'Check that you have the whole link.'} <Contact lead="For help," />
              </p>
              {!problem.wrongLink && (
                <button type="button" className="btn" onClick={() => void load()}>
                  Try again
                </button>
              )}
            </div>
          )}
        </main>
      </>
    )
  }

  const { status, amountDue } = entry
  const kickOff = [formatDate(settings.date, 'full'), formatTime(settings.startTime)].filter(Boolean).join(', ')
  return (
    <>
      <PageTop title={entry.sheet.teamName}>
        {status === 'pending' && (
          <p>
            <strong>You are registered.</strong>{' '}
            {amountDue === null ? 'The organisers will confirm your place.' : `Pay ${money(amountDue)} to confirm your place.`}
          </p>
        )}
        {status === 'confirmed' && (
          <p>
            <strong>You are in.</strong> Your payment has arrived. See you on {kickOff}
            {settings.venue && ` at ${settings.venue}`}.
          </p>
        )}
        {status === 'withdrawn' && <p>This entry has been withdrawn.</p>}
      </PageTop>
      <main id="main" className="section wrap entry">
        {status === 'pending' && <Payment entry={entry} link={key} fresh={fresh} />}
        {status === 'withdrawn' ? (
          <p className="message">
            If that is a mistake, talk to the organisers. <Contact lead="You can" />
          </p>
        ) : (
          <Sheet entry={entry} link={key} onSaved={setEntry} />
        )}
      </main>
    </>
  )
}

function Payment({ entry, link, fresh }: { entry: EntryData; link: string; fresh: boolean }) {
  const { payId, bsb, accountNumber, payIdName, amountDue, reference, captain, emailed } = entry
  const { byPayId, byBank } = waysToPay(entry)
  // Bank apps can refuse a mobile number or a BSB with gaps in it.
  const payIdRow = byPayId && <CopyRow label="PayID" value={payId} copy={payId.replace(/(\d)\s+(?=\d)/g, '$1')} />
  const bankRows = byBank && (
    <>
      <CopyRow label="BSB" value={bsb} copy={bsb.replace('-', '')} />
      <CopyRow label="Account number" value={accountNumber} copy={accountNumber} />
    </>
  )
  const eitherWay = (
    <>
      {(byPayId || byBank) && payIdName && <CopyRow label="Account name" value={payIdName} copy={byBank ? payIdName : undefined} />}
      <CopyRow label="Reference" value={reference} copy={reference} />
    </>
  )
  return (
    <section className="payment" aria-labelledby="payment-title">
      {fresh && emailed && <SpamWarning address={captain.email} />}
      <h2 id="payment-title" className="subtitle">
        {byPayId === byBank ? 'How to pay' : byPayId ? 'Pay by PayID' : 'Pay by bank transfer'}
      </h2>
      {amountDue !== null && <p className="payment-amount">{money(amountDue)}</p>}
      {byPayId && byBank ? (
        <>
          <dl>{payIdRow}</dl>
          <h3>Or by bank transfer</h3>
          <dl>{bankRows}</dl>
          <h3>Either way</h3>
          <dl>{eitherWay}</dl>
        </>
      ) : (
        <dl>
          {payIdRow}
          {bankRows}
          {eitherWay}
        </dl>
      )}
      {byPayId || byBank ? (
        <p>
          {byPayId && byBank
            ? 'In your banking app, pay the PayID or the bank account, not both. '
            : byPayId
              ? 'Choose to pay a PayID in your banking app. '
              : 'Pay from your banking app. '}
          {payIdName && `Before you send, check that your bank shows the name ${payIdName}. `}
          Add the reference so the organisers can match your payment.
        </p>
      ) : (
        <p>The payment details will appear here soon. Come back to this page, or wait for the organisers to contact you.</p>
      )}
      <p>
        Your place is confirmed when the payment arrives{byBank && ', which can take a day or two by bank transfer'}. This page will
        say so.
      </p>
      {fresh && captain.mobile && captain.email && (
        <p>
          The organisers will use {captain.mobile} and {captain.email} to reach you.
        </p>
      )}
      <KeepLink link={link} emailed={emailed && !fresh} />
      <p className="field-hint">
        <Contact lead="Something wrong? You can" />
      </p>
    </section>
  )
}

/** For a captain who has just registered, before they go looking for the email. */
function SpamWarning({ address }: { address: string }) {
  return (
    <div className="spam-warning">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M2.5 5h19v14h-19z" />
        <path d="m3 5.5 9 7.5 9-7.5" />
      </svg>
      <p>
        <strong>Check your spam folder too.</strong> We are emailing these details to {address}, and some email apps put us in spam. If
        yours does, mark the email as not spam so you get the next one.
      </p>
    </div>
  )
}

function KeepLink({ link, emailed }: { link: string; emailed: boolean }) {
  return (
    <div className="keep">
      <p>
        <strong>Keep the link to this page.</strong> It is how you get back to your entry.
        {emailed && ' We have emailed it to you too. If you cannot find the email, look in your spam folder.'}
      </p>
      <CopyButton link label="Copy link" text={`${server.origin}/entry/${link}`} />
    </div>
  )
}

function CopyRow({ label, value, copy }: { label: string; value: string; copy?: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
      {copy && <CopyButton label="Copy" name={`Copy ${label}`} text={copy} />}
    </div>
  )
}

interface SheetProps {
  entry: EntryData
  link: string
  onSaved: (next: EntryData) => void
}

function Sheet({ entry, link, onSaved }: SheetProps) {
  const { settings, reload } = useTournament()
  const [editing, setEditing] = useState(false)
  const [saved, setSaved] = useState(false)
  const { sheet, captain } = entry
  const complete = captain.mobile && captain.email && sheet.starters.some(Boolean)
  if (editing) {
    return (
      <SheetEditor
        entry={entry}
        link={link}
        onClose={(next) => {
          if (next) {
            onSaved(next)
            void reload()
          }
          setSaved(Boolean(next))
          setEditing(false)
        }}
      />
    )
  }
  return (
    <section className="entry-sheet" aria-labelledby="sheet-title">
      <h2 id="sheet-title" className="subtitle">
        Team sheet
      </h2>
      <Lineup sheet={sheet} captain={captain.name} />
      {saved && (
        <p role="status">
          <strong>Your changes are saved.</strong>
        </p>
      )}
      {entry.canEdit ? (
        <>
          <button type="button" className="btn" onClick={() => setEditing(true)}>
            {complete ? 'Change your team' : 'Fill in your team'}
          </button>
          {settings.date && <p className="field-hint">You can change it until {formatDate(addDays(settings.date, -1), 'day')}.</p>}
        </>
      ) : (
        <p className="field-hint">Team sheets are locked now. To change yours, talk to the organisers.</p>
      )}
      {entry.status === 'confirmed' && (
        <p>
          <Link to="/teams">See it on the teams page</Link>
        </p>
      )}
    </section>
  )
}

function Lineup({ sheet, captain }: { sheet: TeamSheet; captain: string }) {
  const { spots } = FORMATIONS[sheet.formation]
  const isCaptain = (name: string) => nameKey(name) === nameKey(captain)
  return (
    <div className="lineup">
      <Field
        formation={sheet.formation}
        player={(i) => {
          const player = sheet.starters[i]
          return (
            <Marker
              kit={i ? sheet.kit : keeperKit(sheet.kit)}
              number={player?.number}
              name={player?.name ?? spots[i]!.name}
              captain={player ? isCaptain(player.name) : false}
              empty={!player}
            />
          )
        }}
      />
      {sheet.subs.length > 0 && (
        <div className="bench">
          {sheet.subs.map((sub, i) => (
            <div key={i}>
              <Marker kit={sub.line === 'GK' ? keeperKit(sheet.kit) : sheet.kit} number={sub.number} name={sub.name} captain={isCaptain(sub.name)} />
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface SheetEditorProps {
  entry: EntryData
  link: string
  onClose: (next: EntryData | null) => void
}

function SheetEditor({ entry, link, onClose }: SheetEditorProps) {
  const { settings } = useTournament()
  const form = useRef<HTMLFormElement>(null)
  const [draft, setDraft] = useState(() => toDraft(entry.sheet, settings.squadMax - STARTERS))
  const [captain, setCaptain] = useState<Captain>(entry.captain)
  const [attempts, setAttempts] = useState(0)
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const checked = validateRegistration({ captain, sheet: draft }, settings)
  const errors: Errors = attempts && !checked.ok ? checked.errors : {}

  useEffect(() => {
    if (attempts) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempts])
  useEffect(() => {
    form.current?.scrollIntoView({ block: 'start' })
  }, [])

  async function save(event: React.FormEvent) {
    event.preventDefault()
    setProblem('')
    if (!checked.ok) return setAttempts(attempts + 1)
    setSaving(true)
    try {
      onClose(await api<EntryData>('PUT', `entry/${link}`, { sheet: draft, captain }))
    } catch (error) {
      setProblem(message(error))
      setSaving(false)
    }
  }

  return (
    <form className="sheet-form entry-editor" ref={form} onSubmit={save} onKeyDown={nextOnEnter} noValidate>
      <SheetFields draft={draft} onChange={setDraft} errors={errors} captain={captain.name} />
      <section className="form-block" aria-labelledby="shirt-title">
        <h2 id="shirt-title" className="subtitle">
          Shirt
        </h2>
        <KitPicker kit={draft.kit} onChange={(kit) => setDraft({ ...draft, kit })} />
      </section>
      <section className="form-block" aria-labelledby="captain-title">
        <h2 id="captain-title" className="subtitle">
          Captain
        </h2>
        <CaptainFields captain={captain} onChange={setCaptain} errors={errors} />
      </section>
      <div className="form-block">
        {(problem || errors.squad || Object.keys(errors).length > 0) && (
          <p className="form-problem" role="alert">
            {problem || errors.squad || 'Some fields above need fixing.'}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={saving}>
            {saving ? 'Saving' : 'Save changes'}
          </button>
          <button type="button" className="btn line" onClick={() => onClose(null)}>
            Cancel
          </button>
        </div>
      </div>
    </form>
  )
}
