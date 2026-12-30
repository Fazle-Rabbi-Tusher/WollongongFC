import { Link } from 'react-router'
import { formatTime } from '../../shared/format'
import { matchTitle, resolver, winnerSide } from '../../shared/knockout'
import type { Match, PublicTeam } from '../../shared/types'
import { Kit, OpenKit } from '../art/Kit'
import { useTournament } from '../lib/tournament'
import './matches.css'

export function MatchList({ matches, showStage = true }: { matches: Match[]; showStage?: boolean }) {
  const { teams, matches: all } = useTournament()
  const byId = new Map(teams.map((team) => [team.id, team]))
  const resolve = resolver(teams, all)
  return (
    <ul className="matches">
      {matches.map((match) => {
        const home = byId.get(resolve(match.home) ?? '')
        const away = byId.get(resolve(match.away) ?? '')
        const winner = winnerSide(match)
        return (
          <li key={match.id} className="match">
            <span className="match-when num">
              {formatTime(match.time) || 'Time to come'}
              {match.pitch && <small>{match.pitch}</small>}
            </span>
            <MatchTeam team={home} label={match.home.label} lost={winner === 'away'} side="home" />
            <Score match={match} />
            <MatchTeam team={away} label={match.away.label} lost={winner === 'home'} side="away" />
            {showStage && <span className="match-stage">{matchTitle(match, all)}</span>}
          </li>
        )
      })}
    </ul>
  )
}

function Score({ match }: { match: Match }) {
  const { homeScore, awayScore, homePens, awayPens, final } = match
  if (homeScore === null || awayScore === null) {
    return (
      <span className="match-score waiting">
        <span>v</span>
      </span>
    )
  }
  return (
    <span className="match-score num">
      <span>
        {homeScore}
        <span className="visually-hidden"> to </span>
        <i aria-hidden="true" />
        {awayScore}
      </span>
      {homePens !== null && awayPens !== null ? (
        <small>
          {homePens} to {awayPens} on penalties
        </small>
      ) : (
        !final && <small className="match-live">In play</small>
      )}
    </span>
  )
}

/** "Winner Quarter-final 1" becomes "Winner QF1", to fit half a phone screen. */
function shorten(label: string) {
  return label.replace('Quarter-final ', 'QF').replace('Semi-final ', 'SF')
}

interface MatchTeamProps {
  team: PublicTeam | undefined
  label: string
  lost: boolean
  side: 'home' | 'away'
}

function MatchTeam({ team, label, lost, side }: MatchTeamProps) {
  const className = `match-team ${side}${lost ? ' lost' : ''}`
  if (!team) {
    return (
      <span className={`${className} unknown`}>
        {label ? (
          <>
            <span className="match-long">{label}</span>
            <span className="match-short">{shorten(label)}</span>
          </>
        ) : (
          <span>To be decided</span>
        )}
        <OpenKit />
      </span>
    )
  }
  return (
    <Link to={`/teams/${team.id}`} className={className}>
      <span>{team.name}</span>
      <Kit kit={team.kit} small />
    </Link>
  )
}
