import { bansStuds, readText, type TextPart } from '../../shared/text'
import { NoStuds } from '../art/NoStuds'
import { Contact } from '../components/Contact'
import { PageTop } from '../components/Frame'
import { LoadFailed } from '../components/LoadFailed'
import { NoStudsBoard } from '../components/NoStudsBoard'
import { Prose } from '../components/Prose'
import { useTitle, useTournament } from '../lib/tournament'
import './rules.css'

const TITLE = 'Game rules'

/** Says "Coming soon" while the organisers have no rules in Settings. */
export function Rules() {
  const { settings, ready, failed } = useTournament()
  useTitle(TITLE)
  return (
    <>
      <PageTop title={TITLE} share={settings.rules !== ''} />
      <main id="main">
        <NoStudsBoard />
        <div className="section wrap">
          {failed && <LoadFailed what="The rules" />}
          {ready &&
            (settings.rules ? (
              <RuleBook text={settings.rules} />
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
        </div>
      </main>
    </>
  )
}

/** Laid out like the Stats page: a list for each heading, with a line under each rule. */
function RuleBook({ text }: { text: string }) {
  const intro: TextPart[] = []
  const lists: { heading: string; rules: string[] }[] = []
  for (const part of readText(text)) {
    const list = lists.at(-1)
    if ('heading' in part) lists.push({ heading: part.heading, rules: [] })
    else if (!list) intro.push(part)
    else if ('text' in part) list.rules.push(part.text)
    else list.rules.push(...part.items.map((item, i) => (part.start === null ? item : `${part.start + i}. ${item}`)))
  }
  return (
    <>
      {intro.length > 0 && <Prose parts={intro} />}
      {lists.length > 0 && (
        <div className="rules">
          {lists.map(({ heading, rules }, i) => (
            <section key={i}>
              <h2 className="subtitle">{heading}</h2>
              <ul>
                {rules.map((rule, j) => (
                  <li key={j} data-card={rule.match(/^(yellow|red) card/i)?.[1]?.toLowerCase()} data-sign={bansStuds(rule) || undefined}>
                    {bansStuds(rule) && <NoStuds />}
                    {rule}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
