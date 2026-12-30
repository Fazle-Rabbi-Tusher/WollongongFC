import { Link } from 'react-router'
import { PageTop } from '../components/Frame'
import { useTitle } from '../lib/tournament'

export function NotFound() {
  useTitle('Page not found')
  return (
    <>
      <PageTop title="Off target" />
      <main id="main" className="section wrap">
        <p className="message">There is nothing at this address. It may have moved, or the link may be missing a part.</p>
        <p className="team-back">
          <Link to="/">Go to the home page</Link>
        </p>
      </main>
    </>
  )
}
