import { Contact } from '../components/Contact'
import { PageTop } from '../components/Frame'
import { LoadFailed } from '../components/LoadFailed'
import { Prose } from '../components/Prose'
import { useTitle, useTournament } from '../lib/tournament'

const TITLE = 'Game rules'

/** Says "Coming soon" until the organisers write the rules in Settings. */
export function Rules() {
  const { settings, ready, failed } = useTournament()
  useTitle(TITLE)
  return (
    <>
      <PageTop title={TITLE} share={settings.rules !== ''} />
      <main id="main" className="section wrap">
        {failed && <LoadFailed what="The rules" />}
        {ready &&
          (settings.rules ? (
            <Prose text={settings.rules} />
          ) : (
            <>
              <h2 className="title">Coming soon</h2>
              <p className="message coming-soon">The rules will be on this page before the tournament.</p>
            </>
          ))}
        {ready && (
          <p className="prose-contact">
            <Contact lead="Questions? You can" />
          </p>
        )}
      </main>
    </>
  )
}
