import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { formatDate, money, plural } from '../../shared/format'
import { FORMATION_IDS, isFormation, STARTERS } from '../../shared/formations'
import type { Captain } from '../../shared/types'
import { validateSignUp, type Errors } from '../../shared/validation'
import { CaptainFields } from '../components/CaptainFields'
import { Contact } from '../components/Contact'
import { PageTop } from '../components/Frame'
import { KitPicker } from '../components/KitPicker'
import { LoadFailed } from '../components/LoadFailed'
import { SheetFields } from '../components/SheetFields'
import { FieldError, nextOnEnter, TextInput } from '../components/TextInput'
import { api, ApiError, message } from '../lib/api'
import { ownEntry, tabStore } from '../lib/browser'
import { changeFormation, emptyDraft, type SheetDraft } from '../lib/draft'
import { useTitle, useTournament } from '../lib/tournament'

const TITLE = 'Register your team'

export function Register() {
  useTitle(TITLE)
  const { settings, open, price, ready, failed, canRegister } = useTournament()
  // Once somebody has started, the last place going elsewhere must not wipe their form.
  const [started, setStarted] = useState(false)
  if (ready && canRegister && !started) setStarted(true)

  if (!ready) {
    return (
      <>
        <PageTop title={TITLE} />
        <main id="main" className="section wrap">
          {failed && <LoadFailed what="Registration" />}
        </main>
      </>
    )
  }
  if (!started) {
    return (
      <>
        <PageTop title={TITLE} />
        <main id="main" className="section wrap">
          <p className="message">
            {open === 0 ? `All ${settings.maxTeams} places are taken.` : 'Registration is closed.'} <Contact lead="To ask about a late place," />
          </p>
          <p className="team-back">
            <Link to="/teams">See the teams</Link>
          </p>
        </main>
      </>
    )
  }
  return (
    <>
      <PageTop title={TITLE} share>
        {price.amount !== null && (
          <p>
            <strong>{money(price.amount)} per team</strong>
            {price.early && settings.fee !== null && ` until ${formatDate(settings.earlyUntil, 'day')}, then ${money(settings.fee)}`}
            . {plural(open, 'place')} left.
          </p>
        )}
      </PageTop>
      <RegisterForm />
    </>
  )
}

/** Opens beside the form, so nobody loses what they have typed. */
function NewTab({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} target="_blank">
      {children}
      <span className="visually-hidden"> (opens in a new tab)</span>
    </Link>
  )
}

interface Saved {
  key: string
  captain: Captain
  draft: SheetDraft
  agreed: boolean
}

function RegisterForm() {
  const { settings, price, reload } = useTournament()
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const form = useRef<HTMLFormElement>(null)

  const [start] = useState((): Saved => {
    const asked = params.get('formation')
    const subs = Math.max(0, settings.squadMax - STARTERS)
    const saved = tabStore.read<Saved>('draft')
    if (saved?.draft?.subs?.length === subs) {
      return isFormation(asked) ? { ...saved, draft: changeFormation(saved.draft, asked) } : saved
    }
    return {
      key: crypto.randomUUID(),
      captain: { name: '', email: '', mobile: '' },
      draft: emptyDraft(isFormation(asked) ? asked : FORMATION_IDS[0]!, subs),
      agreed: false,
    }
  })
  const [captain, setCaptain] = useState(start.captain)
  const [draft, setDraft] = useState(start.draft)
  const [agreed, setAgreed] = useState(start.agreed)
  const [referral, setReferral] = useState('')
  const [attempts, setAttempts] = useState(0)
  const [refused, setRefused] = useState<Errors>({})
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)

  // A formation in the address is only where they start. It must not undo later changes on a reload.
  useEffect(() => {
    if (params.size) setParams({}, { replace: true })
  }, [params, setParams])

  // Phones often reload a tab after you switch apps to look up a name.
  useEffect(() => {
    tabStore.write('draft', { key: start.key, captain, draft, agreed } satisfies Saved)
  }, [start.key, captain, draft, agreed])

  const checked = validateSignUp({ captain, sheet: draft, agreed }, settings)
  const errors: Errors = attempts ? { ...refused, ...(checked.ok ? {} : checked.errors) } : {}
  const wrong = Object.keys(errors).filter((path) => path !== 'squad' && path !== 'agreed').length

  useEffect(() => {
    if (attempts) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempts])

  const editCaptain = (next: Captain) => {
    setCaptain(next)
    setProblem('')
  }
  const editName = (teamName: string) => {
    setDraft({ ...draft, teamName })
    setRefused({})
    setProblem('')
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setProblem('')
    if (!checked.ok) return setAttempts(attempts + 1)
    setSending(true)
    try {
      await api('POST', 'register', { key: start.key, captain, sheet: draft, agreed, referral })
      tabStore.clear('draft')
      ownEntry.write(start.key)
      void reload()
      await navigate(`/entry/${start.key}`, { replace: true, state: { fresh: true } })
    } catch (error) {
      setSending(false)
      setProblem(message(error))
      if (error instanceof ApiError && Object.keys(error.fields).length) {
        setRefused(error.fields)
        setAttempts(attempts + 1)
      }
    }
  }

  return (
    <main id="main" className="section wrap">
      <form className="sheet-form" ref={form} onSubmit={submit} onKeyDown={nextOnEnter} noValidate>
        <section className="form-block" aria-labelledby="team-title">
          <h2 id="team-title" className="subtitle">
            Team
          </h2>
          <TextInput name="teamName" label="Team name" value={draft.teamName} onChange={editName} error={errors.teamName} autoComplete="off" maxLength={40} enterKeyHint="next" />
          <KitPicker kit={draft.kit} onChange={(kit) => setDraft({ ...draft, kit })} />
          <p className="field-hint">Pick the closest match to what you will wear.</p>
        </section>

        <section className="form-block" aria-labelledby="captain-title">
          <h2 id="captain-title" className="subtitle">
            Captain
          </h2>
          <CaptainFields captain={captain} onChange={editCaptain} errors={errors} />
        </section>

        <SheetFields draft={draft} onChange={setDraft} errors={errors} captain={captain.name} />

        <div className="trap" aria-hidden="true">
          <label htmlFor="referral">Leave this empty</label>
          <input id="referral" name="referral" tabIndex={-1} autoComplete="off" value={referral} onChange={(event) => setReferral(event.target.value)} />
        </div>

        <section className="form-block" aria-label="Send">
          {(problem || wrong > 0 || errors.squad) && (
            <p className="form-problem" role="alert">
              {problem || [errors.squad, `${plural(wrong, 'field')} above ${wrong === 1 ? 'needs' : 'need'} fixing.`].filter(Boolean).join(' ')}
            </p>
          )}
          {(settings.terms || settings.rules) && (
            <div className="agree">
              <label className="check" data-wrong={errors.agreed ? true : undefined}>
                <input
                  type="checkbox"
                  name="agreed"
                  checked={agreed}
                  onChange={(event) => {
                    setAgreed(event.target.checked)
                    setProblem('')
                  }}
                  aria-invalid={errors.agreed ? true : undefined}
                  aria-describedby={errors.agreed && 'agreed-error'}
                />
                <span>
                  My players and I agree to the {settings.terms && <NewTab to="/terms">terms and conditions</NewTab>}
                  {settings.terms && settings.rules && ' and the '}
                  {settings.rules && <NewTab to="/rules">game rules</NewTab>}.
                </span>
              </label>
              <FieldError name="agreed" error={errors.agreed} />
            </div>
          )}
          <button type="submit" className="btn form-send" disabled={sending}>
            {sending ? 'Registering your team' : 'Register your team'}
          </button>
          {price.amount !== null && <p>Next, you pay {money(price.amount)} to confirm your place.</p>}
          <p className="field-hint">
            Player names, numbers and positions appear on the public team page. The captain&rsquo;s email and mobile only go to the
            organisers.
          </p>
        </section>
      </form>
    </main>
  )
}
