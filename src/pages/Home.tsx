import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { formatDate, formatTimeRange, money } from '../../shared/format'
import { FORMATION_IDS, FORMATIONS } from '../../shared/formations'
import { plannedKnockouts, resolver, winnerSide } from '../../shared/knockout'
import { byKickoff, tables } from '../../shared/standings'
import type { FormationId } from '../../shared/types'
import { Drink } from '../art/Drink'
import { Field } from '../art/Field'
import { HeroBall } from '../art/HeroBall'
import { Kit } from '../art/Kit'
import { HOUSE_KEEPER, HOUSE_KIT } from '../art/kits'
import { Trophy } from '../art/Trophy'
import { CopyButton } from '../components/CopyButton'
import { FormationPicker } from '../components/FormationPicker'
import { Top } from '../components/Frame'
import { LeaderList } from '../components/LeaderList'
import { LoadFailed } from '../components/LoadFailed'
import { Marker } from '../components/Marker'
import { MatchList } from '../components/Matches'
import { NoStudsBoard } from '../components/NoStudsBoard'
import { Standings } from '../components/Standings'
import { server } from '../lib/api'
import { useTitle, useTournament } from '../lib/tournament'
import './home.css'

export function Home() {
  useTitle('')
  const { failed } = useTournament()
  return (
    <>
      <Hero />
      <main id="main">
        {!failed && (
          <>
            <Prizes />
            <TableSection />
            <MatchDay />
            <PickYourSeven />
            <NoStudsBoard />
            <TheDay />
          </>
        )}
      </main>
    </>
  )
}

function Hero() {
  const { settings, ready, failed } = useTournament()
  const [first, ...rest] = settings.name.split(' ')
  return (
    <Top className="hero">
      <div className="wrap hero-in">
        <div className="hero-lead">
          <p className="hero-kind">7-a-side football tournament</p>
          <h1 className="hero-title">
            {first}
            <br />
            {rest.join(' ')}
          </h1>
        </div>
        <div className="hero-art">
          <HeroBall />
        </div>
        <div className="hero-facts" data-ready={ready || failed}>
          {failed ? (
            <LoadFailed what="The event details" />
          ) : (
            <>
              <p className="hero-when">
                {settings.date ? formatDate(settings.date) : 'Date to be announced'}
                <span>{[formatTimeRange(settings.startTime, settings.endTime), settings.venue].filter(Boolean).join(', ')}</span>
              </p>
              <EntryOffer />
            </>
          )}
        </div>
      </div>
    </Top>
  )
}

/** The sign-up button with today's price, or why it is not there. */
function EntryOffer() {
  const { settings, matches, price, open, canRegister } = useTournament()
  const more = (
    <>
      <Link to="/rules" className="btn line">
        Game rules
      </Link>
      <CopyButton share label="Share" text={`${server.origin}/`} className="btn line" />
    </>
  )
  if (!canRegister) {
    return (
      <>
        <div className="hero-actions">
          {matches.length > 0 && (
            <Link to="/fixtures" className="btn hero-cta">
              Fixtures and results
            </Link>
          )}
          {more}
        </div>
        <p className="offer">{open === 0 ? `All ${settings.maxTeams} places are taken.` : 'Registration is closed.'}</p>
      </>
    )
  }
  return (
    <>
      <div className="hero-actions">
        <Link to="/register" className="btn hero-cta">
          Register your team
        </Link>
        {more}
      </div>
      {price.amount !== null && (
        <p className="offer">
          <strong>{money(price.amount)} per team</strong>
          {price.early && settings.fee !== null && (
            <>
              {' '}
              until {formatDate(settings.earlyUntil, 'day')}, then {money(settings.fee)}
            </>
          )}
        </p>
      )}
    </>
  )
}

/** The team that won the final, or topped the only table if there are no knockouts. */
function useChampions() {
  const { teams, matches, settings } = useTournament()
  const resolve = resolver(teams, matches)
  const final = matches.find((match) => match.stage === 'final')
  const side = final && winnerSide(final)
  const league = !settings.knockout && tables(teams, matches).length === 1 && matches.every((match) => match.stage === 'group')
  const id = side ? resolve(final[side]) : league ? resolve({ teamId: null, label: '1st place' }) : null
  return teams.find((team) => team.id === id)
}

/** Sets a longer amount smaller, so it takes the room of one with `room` characters. */
const fit = (amount: string, room: number) => ({ '--fit': Math.min(1, room / amount.length) }) as CSSProperties

function Prizes() {
  const { settings, ready } = useTournament()
  const champions = useChampions()
  const { prizeWinner, prizeRunnerUp, prizeNote } = settings
  if (champions) {
    return (
      <section className="prizes on-dark" aria-labelledby="champions-title">
        <div className="wrap prizes-in champions">
          <Trophy className="prizes-cup" />
          <div>
            <h2 id="champions-title">Champions</h2>
            <p className="title">
              <Link to={`/teams/${champions.id}`}>{champions.name}</Link>
            </p>
          </div>
          <Kit kit={champions.kit} />
        </div>
      </section>
    )
  }
  if (prizeWinner === null && prizeRunnerUp === null) return null
  const star = prizeNote ? <sup>*</sup> : null
  return (
    <section className="prizes on-dark" aria-label="Prizes">
      <div className="wrap prizes-in" data-ready={ready}>
        <Trophy className="prizes-cup" />
        <dl>
          {prizeWinner !== null && (
            <div className="first">
              <dt>Winners take the trophy and</dt>
              <dd style={fit(money(prizeWinner), 6)}>
                {money(prizeWinner)}
                {star}
              </dd>
            </div>
          )}
          {prizeRunnerUp !== null && (
            <div>
              <dt>Runners-up take</dt>
              <dd style={fit(money(prizeRunnerUp), 4)}>
                {money(prizeRunnerUp)}
                {star}
              </dd>
            </div>
          )}
        </dl>
        {prizeNote && <p className="prizes-note">* {prizeNote}</p>}
      </div>
    </section>
  )
}

function TableSection() {
  const { settings, open, ready, canRegister } = useTournament()
  return (
    <section className="section wrap" aria-labelledby="table-title">
      <div className="section-head">
        <h2 id="table-title" className="title">
          Table
        </h2>
        {ready && canRegister && (
          <p>
            <strong className="num">{open}</strong> of {settings.maxTeams} places left
          </p>
        )}
      </div>
      <Standings />
    </section>
  )
}

/** Fixtures and top scorers, side by side where there is room. */
function MatchDay() {
  const { settings, ready } = useTournament()
  if (!ready) return null
  const paired = settings.stats.includes('goals')
  return (
    <div className={paired ? 'section wrap match-day paired' : 'section wrap match-day'}>
      <MatchSection compact={paired} />
      {paired && (
        <section aria-labelledby="scorers-title">
          <div className="section-head">
            <h2 id="scorers-title" className="title">
              Top scorers
            </h2>
            <Link to="/stats">All stats</Link>
          </div>
          <LeaderList stat="goals" limit={5} />
        </section>
      )}
    </div>
  )
}

/** What is next, or the latest results once everything has been played. Before the draw, the knockouts to come. */
function MatchSection({ compact }: { compact: boolean }) {
  const { matches, settings } = useTournament()
  const drawn = matches.length > 0
  const ordered = [...matches].sort(byKickoff)
  const coming = ordered.filter((match) => !match.final)
  const planned = drawn ? [] : plannedKnockouts(settings)
  const shown = !drawn ? planned.slice(0, 4) : coming.length ? coming.slice(0, 5) : ordered.slice(-5)
  return (
    <section aria-labelledby="matches-title">
      <div className="section-head">
        <h2 id="matches-title" className="title">
          {drawn && !coming.length ? 'Results' : 'Fixtures'}
        </h2>
        <Link to="/fixtures">All fixtures</Link>
      </div>
      {!drawn && <p className="match-day-note">Group matches and kick-off times go up once the draw is made.</p>}
      {shown.length > 0 && <MatchList matches={shown} all={drawn ? undefined : planned} compact={compact} />}
    </section>
  )
}

/** Shirt numbers traditionally worn in each position. */
const CLASSIC: Record<string, number> = { GK: 1, RB: 2, LB: 3, CB: 5, DM: 6, RM: 7, CM: 8, ST: 9, RF: 9, LF: 10, LM: 11 }

function PickYourSeven() {
  const { settings, price, canRegister } = useTournament()
  const [formation, setFormation] = useState<FormationId>(FORMATION_IDS[0]!)
  const { spots, summary } = FORMATIONS[formation]
  const subs = settings.squadMax - 7
  if (!canRegister) return null
  return (
    <section className="seven on-dark" aria-labelledby="seven-title">
      <div className="wrap seven-in">
        <div className="seven-text">
          <h2 id="seven-title" className="title">
            Pick your seven
          </h2>
          <ol className="steps">
            <li>
              <h3>Fill in your team sheet</h3>
              <p>
                Seven starters in their positions{subs > 0 && `, up to ${subs} ${subs === 1 ? 'sub' : 'subs'}`}, and shirt
                numbers if you have them.
              </p>
            </li>
            <li>
              <h3>Pay the entry fee</h3>
              <p>
                {price.amount !== null && `${money(price.amount)} per team right now. `}
                You see how to pay as soon as you register.
              </p>
            </li>
            <li>
              <h3>Take your place</h3>
              <p>Your team joins the table once the payment arrives.</p>
            </li>
          </ol>
          <Link to={`/register?formation=${formation}`} className="btn light">
            Start with {formation}
          </Link>
        </div>
        <div className="seven-field">
          <FormationPicker value={formation} onChange={setFormation} />
          <Field
            tilt
            formation={formation}
            label={`${formation}. ${summary}`}
            player={(i) => {
              const spot = spots[i]!
              return <Marker kit={i ? HOUSE_KIT : HOUSE_KEEPER} number={CLASSIC[spot.code]} name={spot.name} />
            }}
          />
          <p className="seven-summary">{summary}</p>
        </div>
      </div>
    </section>
  )
}

function TheDay() {
  const { settings, ready } = useTournament()
  const [lead, ...more] = settings.info.split(/\n{2,}/)
  const map = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `${settings.venue.replace(/\bUOW\b/, 'University of Wollongong')} NSW`,
  )}`
  return (
    <section className="day turf on-turf" aria-labelledby="day-title">
      <Drink className="day-drink" />
      <div className="wrap day-in" data-ready={ready}>
        <h2 id="day-title" className="title">
          Make a day of it
        </h2>
        {lead && <p className="day-lead">{lead}</p>}
        {more.length > 0 && (
          <div className="day-info">
            {more.map((paragraph, i) => (
              <p key={i}>{paragraph}</p>
            ))}
          </div>
        )}
        {settings.venue && (
          <a href={map} className="btn light">
            Find {settings.venue} on the map
          </a>
        )}
      </div>
    </section>
  )
}
