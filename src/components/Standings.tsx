import { Link } from 'react-router'
import { goingThrough } from '../../shared/knockout'
import { tables, type Row, type Table } from '../../shared/standings'
import type { PublicTeam } from '../../shared/types'
import { Kit, OpenKit } from '../art/Kit'
import { useTournament } from '../lib/tournament'
import './standings.css'

const COLUMNS: [short: string, long: string, className?: string][] = [
  ['P', 'Played'],
  ['W', 'Won'],
  ['D', 'Drawn'],
  ['L', 'Lost'],
  ['GF', 'Goals for', 'wide'],
  ['GA', 'Goals against', 'wide'],
  ['GD', 'Goal difference'],
]

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `\u2212${-value}` : '0')
const RESULTS = { W: 'Won', D: 'Drew', L: 'Lost' }

/** Every table for the current stage: one before the draw, one per group after it. */
export function Standings() {
  const { teams, matches, settings, ready } = useTournament()
  if (!ready) return <div className="standings-wait" aria-busy="true" />
  const all = tables(teams, matches)
  const through = goingThrough(all, settings.knockout)
  return (
    <div className={all.length > 1 ? 'standings-groups' : undefined}>
      {all.map((table) => (
        <StandingsTable key={table.group ?? 'all'} table={table} through={through} compact={all.length > 1} />
      ))}
    </div>
  )
}

function StandingsTable({ table, through, compact }: { table: Table; through: Set<string>; compact: boolean }) {
  const { teams, held, open, canRegister } = useTournament()
  const byId = new Map(teams.map((team) => [team.id, team]))
  const places = table.group === null ? { held, open } : { held: 0, open: 0 }
  const columns = COLUMNS.length + (compact ? 0 : 1) + 1

  return (
    <table className={compact ? 'standings compact' : 'standings'}>
      <caption className={compact ? undefined : 'visually-hidden'}>{compact ? `Group ${table.group}` : 'All teams'}</caption>
      <thead>
        <tr>
          <th scope="col" className="pos">
            <span className="visually-hidden">Position</span>
          </th>
          <th scope="col" className="team">
            Team
          </th>
          {COLUMNS.map(([short, long, className]) => (
            <th key={short} scope="col" className={className}>
              <abbr title={long}>{short}</abbr>
            </th>
          ))}
          {!compact && (
            <th scope="col" className="form">
              Form
            </th>
          )}
          <th scope="col" className="points">
            <abbr title="Points">Pts</abbr>
          </th>
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row, i) => (
          <TeamRow
            key={row.teamId}
            row={row}
            team={byId.get(row.teamId)!}
            position={i + 1}
            through={through.has(row.teamId)}
            compact={compact}
          />
        ))}
        {Array.from({ length: places.held }, (_, i) => (
          <tr key={`held${i}`} className="held">
            <td className="pos num">{table.rows.length + i + 1}</td>
            <th scope="row" className="team">
              <span>
                <OpenKit />
                Place held
              </span>
            </th>
            <td colSpan={columns} className="state">
              Waiting for payment
            </td>
          </tr>
        ))}
        {Array.from({ length: places.open }, (_, i) => (
          <tr key={`open${i}`} className="open">
            <td className="pos num">{table.rows.length + places.held + i + 1}</td>
            <th scope="row" className="team">
              <span>
                <OpenKit />
                Open place
              </span>
            </th>
            <td colSpan={columns} className="state">
              {canRegister && i === 0 && <Link to="/register">Claim it</Link>}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

interface TeamRowProps {
  row: Row
  team: PublicTeam
  position: number
  through: boolean
  compact: boolean
}

function TeamRow({ row, team, position, through, compact }: TeamRowProps) {
  return (
    <tr className={through ? 'through' : undefined}>
      <td className="pos num">
        <span>{position}</span>
      </td>
      <th scope="row" className="team">
        <Link to={`/teams/${team.id}`}>
          <Kit kit={team.kit} small />
          {team.name}
        </Link>
      </th>
      <td className="num">{row.played}</td>
      <td className="num">{row.won}</td>
      <td className="num">{row.drawn}</td>
      <td className="num">{row.lost}</td>
      <td className="num wide">{row.for}</td>
      <td className="num wide">{row.against}</td>
      <td className="num">{signed(row.difference)}</td>
      {!compact && (
        <td className="form">
          <span className="form-run">
            {row.form.slice(-5).map((result, i) => (
              <abbr key={i} title={RESULTS[result]} className={result}>
                {result}
              </abbr>
            ))}
          </span>
        </td>
      )}
      <td className="num points">{row.points}</td>
    </tr>
  )
}
