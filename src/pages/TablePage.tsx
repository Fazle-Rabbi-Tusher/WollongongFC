import { places, whoGoesThrough } from '../../shared/knockout'
import { TIEBREAK } from '../../shared/standings'
import { PageTop } from '../components/Frame'
import { Standings } from '../components/Standings'
import { useTitle, useTournament } from '../lib/tournament'

export function TablePage() {
  useTitle('Table')
  const { teams, settings, matches } = useTournament()
  const groups = new Set(teams.flatMap((team) => team.group ?? [])).size
  const rule = whoGoesThrough(groups, settings.knockout)
  return (
    <>
      <PageTop title="Table" />
      <main id="main" className="section wrap">
        <Standings />
        <p className="table-note">
          {TIEBREAK} {rule} {rule && matches.some((match) => match.final) && 'They are marked in blue as things stand.'}{' '}
          {rule && places(groups, settings.knockout).best > 0 && 'Teams from different groups are compared on averages per match.'}
        </p>
      </main>
    </>
  )
}
