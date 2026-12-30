import { useState } from 'react'
import { Link } from 'react-router'
import { leaders, type Leader } from '../../shared/stats'
import type { StatId } from '../../shared/types'
import { Kit, OpenKit } from '../art/Kit'
import { keeperKit } from '../art/kits'
import { useTournament } from '../lib/tournament'
import './leader-list.css'

/** What a screen reader says after the number. */
const UNITS: Record<Exclude<StatId, 'cards'>, [one: string, many: string]> = {
  goals: ['goal', 'goals'],
  assists: ['assist', 'assists'],
  best: ['award', 'awards'],
  cleanSheets: ['clean sheet', 'clean sheets'],
  teamGoals: ['goal', 'goals'],
}

interface Props {
  stat: StatId
  /** How many to show at first. */
  limit: number
  /** For the Stats page: a button shows everyone, and a list with nobody on it stays short. */
  full?: boolean
}

/** Who leads in one of the stats. Whoever is on top gets a full-size shirt. */
export function LeaderList({ stat, limit, full = false }: Props) {
  const { teams, matches } = useTournament()
  const [open, setOpen] = useState(false)
  const rows = leaders(stat, teams, matches)
  if (!rows.length) return <Nobody stat={stat} places={full ? 1 : 3} />

  // With a crowd on top, nobody stands out.
  const big = stat !== 'cards' && rows.filter(({ place }) => place === 1).length < 3
  return (
    <>
      <ol className="leaders">
        {(open ? rows : rows.slice(0, limit)).map((row) => (
          <LeaderRow key={row.key} row={row} stat={stat} big={big && row.place === 1} />
        ))}
      </ol>
      {full && rows.length > limit && (
        <button type="button" className="btn line small leaders-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show fewer' : `Show all ${rows.length}`}
        </button>
      )}
    </>
  )
}

function LeaderRow({ row, stat, big }: { row: Leader; stat: StatId; big: boolean }) {
  const { place, name, team, player, count, yellow = 0, red = 0 } = row
  const inGoal = player !== null && team.starters[0]?.id === player.id
  return (
    <li className={big ? 'leader first' : 'leader'}>
      {stat !== 'cards' && <span className="leader-place num">{place}</span>}
      <Link to={`/teams/${team.id}`} className="leader-who">
        <Kit kit={inGoal ? keeperKit(team.kit) : team.kit} number={big ? player?.number : null} small={!big} />
        <span>
          <strong>{name}</strong>
          {name !== team.name && <span>{team.name}</span>}
        </span>
      </Link>
      {stat === 'cards' ? (
        <span className="leader-cards">
          {yellow > 0 && <CardCount count={yellow} colour="yellow" />}
          {red > 0 && <CardCount count={red} colour="red" />}
        </span>
      ) : (
        <span className="leader-count num">
          {count}
          <span className="visually-hidden"> {UNITS[stat][count === 1 ? 0 : 1]}</span>
        </span>
      )}
    </li>
  )
}

const CardCount = ({ count, colour }: { count: number; colour: 'yellow' | 'red' }) => (
  <span className={`card-mark ${colour}`}>
    {count}
    <span className="visually-hidden"> {colour}</span>
  </span>
)

/** The list before anyone is on it, with the top places waiting to be taken. */
function Nobody({ stat, places }: { stat: StatId; places: number }) {
  const text = stat === 'best' ? 'Nobody yet' : `No ${stat === 'cards' ? 'cards' : UNITS[stat][1]} yet`
  if (stat === 'cards') {
    return (
      <ul className="leaders nobody">
        <li className="leader">
          <span className="leader-who">
            <OpenKit />
            <span>{text}</span>
          </span>
        </li>
      </ul>
    )
  }
  return (
    <ol className="leaders nobody">
      {Array.from({ length: places }, (_, i) => (
        <li key={i} className={i ? 'leader' : 'leader first'} aria-hidden={i > 0}>
          <span className="leader-place num">{i + 1}</span>
          <span className="leader-who">
            <OpenKit />
            {i === 0 && <span>{text}</span>}
          </span>
        </li>
      ))}
    </ol>
  )
}
