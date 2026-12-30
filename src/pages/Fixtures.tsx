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
  const { matches, ready, failed } = useTournament()
  const stages = (Object.keys(PLURALS) as Stage[])
    .map((stage) => ({ stage, list: matches.filter((match) => match.stage === stage).sort(byKickoff) }))
    .filter(({ list }) => list.length)
  return (
    <>
      <PageTop title="Fixtures" share />
      <main id="main" className="section wrap stack">
        {stages.map(({ stage, list }) => (
          <section key={stage} aria-label={PLURALS[stage]}>
            {stages.length > 1 && <h2 className="subtitle">{PLURALS[stage]}</h2>}
            <MatchList matches={list} showStage={stage === 'group' || list.length > 1} />
          </section>
        ))}
        {ready && !stages.length && <p className="message">Fixtures go up here once the draw is made.</p>}
        {failed && <LoadFailed what="The fixtures" />}
      </main>
    </>
  )
}
