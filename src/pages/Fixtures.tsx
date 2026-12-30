import { plannedKnockouts } from '../../shared/knockout'
import { STAGE_NAMES } from '../../shared/schedule'
import { byKickoff } from '../../shared/standings'
import type { Stage } from '../../shared/types'
import { PageTop } from '../components/Frame'
import { LoadFailed } from '../components/LoadFailed'
import { MatchList } from '../components/Matches'
import { useTitle, useTournament } from '../lib/tournament'

const PLURALS: Record<Stage, string> = { ...STAGE_NAMES, quarter: 'Quarter-finals', semi: 'Semi-finals' }

export function Fixtures() {
  useTitle('Fixtures')
  const { matches, settings, ready, failed } = useTournament()
  // Until the draw, the knockouts already show how the day will go.
  const drawn = matches.length > 0
  const shown = drawn || !ready ? matches : plannedKnockouts(settings)
  const stages = (Object.keys(PLURALS) as Stage[])
    .map((stage) => ({ stage, list: shown.filter((match) => match.stage === stage).sort(byKickoff) }))
    .filter(({ list }) => list.length)
  return (
    <>
      <PageTop title="Fixtures" share />
      <main id="main" className="section wrap stack">
        {ready && !drawn && (
          <p className="message">
            {stages.length
              ? 'The group matches and every kick-off time go up here once the draw is made. After the groups, it goes like this.'
              : 'Fixtures go up here once the draw is made.'}
          </p>
        )}
        {stages.map(({ stage, list }) => (
          <section key={stage} aria-label={PLURALS[stage]}>
            {stages.length > 1 && <h2 className="subtitle">{PLURALS[stage]}</h2>}
            <MatchList matches={list} all={shown} showStage={stage === 'group' || list.length > 1} />
          </section>
        ))}
        {failed && <LoadFailed what="The fixtures" />}
      </main>
    </>
  )
}
