import { formatDate, plural } from '../../shared/format'
import { STAT_NAMES } from '../../shared/stats'
import type { StatId } from '../../shared/types'
import { PageTop } from '../components/Frame'
import { LeaderList } from '../components/LeaderList'
import { LoadFailed } from '../components/LoadFailed'
import { useTitle, useTournament } from '../lib/tournament'
import { NotFound } from './NotFound'
import './stats.css'

const NOTES: Partial<Record<StatId, string>> = {
  cleanSheets: 'For the goalkeeper on the team sheet.',
  teamGoals: 'Every match counts, knockouts too.',
}

export function Stats() {
  useTitle('Stats')
  const { settings, matches, ready, failed } = useTournament()
  if (ready && !settings.stats.length) return <NotFound />

  // Like the lists, this counts matches that are still going.
  const played = matches.filter((match) => match.homeScore !== null)
  const goals = played.reduce((sum, match) => sum + (match.homeScore ?? 0) + (match.awayScore ?? 0), 0)
  return (
    <>
      <PageTop title="Stats" share>
        {ready &&
          (played.length ? (
            <p>
              <strong>{plural(goals, 'goal')}</strong> in {plural(played.length, 'match', 'matches')} so far.
            </p>
          ) : (
            <p>Counting starts with the first match{settings.date && ` on ${formatDate(settings.date)}`}.</p>
          ))}
      </PageTop>
      <main id="main" className="section wrap">
        {failed && <LoadFailed what="The stats" />}
        {ready && (
          <div className="stats">
            {settings.stats.map((stat) => (
              <section key={stat} aria-labelledby={`${stat}-title`}>
                <h2 id={`${stat}-title`} className="subtitle">
                  {STAT_NAMES[stat]}
                </h2>
                <LeaderList stat={stat} limit={stat === 'goals' ? 10 : 5} full />
                {NOTES[stat] && <p className="stats-note">{NOTES[stat]}</p>}
              </section>
            ))}
          </div>
        )}
      </main>
    </>
  )
}
