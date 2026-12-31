import type { TextPart } from '../../shared/text'
import './prose.css'

/** The organisers' own words, from Settings. */
export function Prose({ parts }: { parts: TextPart[] }) {
  return (
    <div className="prose">
      {parts.map((part, i) => {
        if ('heading' in part) return <h2 key={i}>{part.heading}</h2>
        if ('text' in part) return <p key={i}>{part.text}</p>
        const items = part.items.map((item, j) => <li key={j}>{item}</li>)
        return part.start === null ? <ul key={i}>{items}</ul> : <ol key={i} start={part.start}>{items}</ol>
      })}
    </div>
  )
}
