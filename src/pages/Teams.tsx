import { Link } from 'react-router'
import { Kit, OpenKit } from '../art/Kit'
import { PageTop } from '../components/Frame'
import { LoadFailed } from '../components/LoadFailed'
import { useTitle, useTournament } from '../lib/tournament'
import './teams.css'

export function Teams() {
  useTitle('Teams')
  const { teams, held, open, canRegister, ready, failed } = useTournament()
  return (
    <>
      <PageTop title="Teams" share />
      <main id="main" className="section wrap">
        {failed && <LoadFailed what="The teams" />}
        {ready && (
          <ul className="shirts">
            {teams.map((team) => (
              <li key={team.id}>
                <Link to={`/teams/${team.id}`}>
                  <Kit kit={team.kit} />
                  <h2>{team.name}</h2>
                  {team.group && <p>Group {team.group}</p>}
                </Link>
              </li>
            ))}
            {Array.from({ length: held }, (_, i) => (
              <li key={`held${i}`} className="shirt-held">
                <div>
                  <OpenKit />
                  <h2>Place held</h2>
                  <p>Waiting for payment</p>
                </div>
              </li>
            ))}
            {Array.from({ length: open }, (_, i) => (
              <li key={`open${i}`} className="shirt-open">
                <div>
                  <OpenKit />
                  <h2>Open place</h2>
                  {canRegister && i === 0 && <Link to="/register">Claim it</Link>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  )
}
