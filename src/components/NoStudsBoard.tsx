import { studsRule } from '../../shared/text'
import { NoStuds } from '../art/NoStuds'
import { useTournament } from '../lib/tournament'
import './no-studs-board.css'

/** A board beside the pitch, up for as long as the game rules say no studs. */
export function NoStudsBoard() {
  const { settings, ready } = useTournament()
  const rule = studsRule(settings.rules)
  if (!ready || !rule) return null
  return (
    <div className="studs-board">
      <div className="wrap">
        <NoStuds />
        <p>
          <strong>{rule.ban}</strong> {rule.more}
        </p>
      </div>
    </div>
  )
}
