import { readText } from '../../shared/text'
import { Contact } from '../components/Contact'
import { PageTop } from '../components/Frame'
import { LoadFailed } from '../components/LoadFailed'
import { Prose } from '../components/Prose'
import { useTitle, useTournament } from '../lib/tournament'
import { NotFound } from './NotFound'

const TITLE = 'Terms and conditions'

export function Terms() {
  const { settings, ready, failed } = useTournament()
  useTitle(TITLE)
  if (ready && !settings.terms) return <NotFound />
  return (
    <>
      <PageTop title={TITLE} />
      <main id="main" className="section wrap">
        {failed && <LoadFailed what="The terms" />}
        {ready && (
          <>
            <Prose parts={readText(settings.terms)} />
            <p className="prose-contact">
              <Contact lead="Questions? You can" />
            </p>
          </>
        )}
      </main>
    </>
  )
}
