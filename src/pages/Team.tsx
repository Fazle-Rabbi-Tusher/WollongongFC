import { Link, useParams } from 'react-router'
import { FORMATIONS } from '../../shared/formations'
import { resolver } from '../../shared/knockout'
import { byKickoff } from '../../shared/standings'
import type { Line, PublicPlayer } from '../../shared/types'
import { Field } from '../art/Field'
import { Kit } from '../art/Kit'
import { keeperKit } from '../art/kits'
import { PageTop } from '../components/Frame'
import { LoadFailed } from '../components/LoadFailed'
import { Marker } from '../components/Marker'
import { MatchList } from '../components/Matches'
import { useTitle, useTournament } from '../lib/tournament'
import { NotFound } from './NotFound'
import './teams.css'

const HEADINGS: Record<Line, string> = { GK: 'Goalkeepers', DEF: 'Defenders', MID: 'Midfielders', FWD: 'Forwards' }

export function Team() {
  const { id } = useParams()
  const { teams, matches, ready, failed } = useTournament()
  const team = teams.find((other) => other.id === id)
  useTitle(team?.name ?? 'Team')
  if (!team && ready) return <NotFound />
  if (!team) {
    return (
      <>
        <PageTop title="Team" />
        <main id="main" className="section wrap">
          {failed && <LoadFailed what="This team" />}
        </main>
      </>
    )
  }

  const { spots } = FORMATIONS[team.formation]
  const squad: (PublicPlayer & { line: Line; sub: boolean })[] = [
    ...team.starters.flatMap((player, i) => (player ? [{ ...player, line: spots[i]!.line, sub: false }] : [])),
    ...team.subs.map((player) => ({ ...player, sub: true })),
  ]
  const resolve = resolver(teams, matches)
  const theirs = matches
    .filter((match) => resolve(match.home) === team.id || resolve(match.away) === team.id)
    .sort(byKickoff)

  return (
    <>
      <PageTop title={team.name} share>
        {team.group && <p>Group {team.group}</p>}
      </PageTop>
      <main id="main" className="wrap section team-page">
        <figure className="team-field">
          <Field
            formation={team.formation}
            label={`${team.name} in a ${team.formation} formation`}
            player={(i) => {
              const player = team.starters[i]
              return (
                <Marker
                  kit={i ? team.kit : keeperKit(team.kit)}
                  number={player?.number}
                  name={player?.name ?? spots[i]!.name}
                  captain={player?.captain}
                  empty={!player}
                />
              )
            }}
          />
          <figcaption>
            <strong>{team.formation}</strong> {FORMATIONS[team.formation].summary}
          </figcaption>
        </figure>
        <section className="squad" aria-labelledby="squad-title">
          <h2 id="squad-title" className="subtitle">
            Squad
          </h2>
          {(Object.keys(HEADINGS) as Line[]).map((line) => {
            const players = squad.filter((player) => player.line === line)
            if (!players.length) return null
            return (
              <div key={line} className="squad-line">
                <h3>{players.length === 1 ? HEADINGS[line].slice(0, -1) : HEADINGS[line]}</h3>
                <ul>
                  {players.map((player, i) => (
                    <li key={i}>
                      <Kit kit={line === 'GK' ? keeperKit(team.kit) : team.kit} number={player.number} small />
                      <span>
                        {player.name}
                        {player.captain && <em>Captain</em>}
                        {player.sub && <em>Substitute</em>}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )
          })}
        </section>
        {theirs.length > 0 && (
          <section className="team-matches" aria-labelledby="team-matches-title">
            <h2 id="team-matches-title" className="subtitle">
              Matches
            </h2>
            <MatchList matches={theirs} />
          </section>
        )}
        <p className="team-back">
          <Link to="/teams">All teams</Link>
        </p>
      </main>
    </>
  )
}
