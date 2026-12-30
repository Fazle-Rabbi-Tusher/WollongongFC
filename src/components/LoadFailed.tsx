import { useTournament } from '../lib/tournament'

/** Stands in for anything the server should have sent, so a lost connection never looks like an empty cup. */
export function LoadFailed({ what }: { what: string }) {
  const { reload } = useTournament()
  return (
    <div className="load-failed">
      <p className="message">{what} did not load. Check your connection, then try again.</p>
      <button type="button" className="btn" onClick={() => void reload()}>
        Try again
      </button>
    </div>
  )
}
