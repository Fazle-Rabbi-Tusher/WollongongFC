import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { OrganiserData } from '../../shared/types'
import { api, ApiError, message } from '../lib/api'
import { useTournament } from '../lib/tournament'

interface Organiser {
  data: OrganiserData
  /** Sends a change, then refreshes. Reports a failure and rethrows it, so forms stay open. */
  send: <T>(method: string, path: string, body?: unknown, done?: string | ((answer: T) => string)) => Promise<T>
}

const Context = createContext<Organiser | null>(null)

export function useOrganiser(): Organiser {
  const value = useContext(Context)
  if (!value) throw new Error('useOrganiser needs an OrganiserProvider')
  return value
}

interface Props {
  /** Shown until somebody has signed in. */
  signIn: (onDone: () => void, problem: string) => ReactNode
  children: ReactNode
}

export function OrganiserProvider({ signIn, children }: Props) {
  const { reload: reloadSite } = useTournament()
  const [data, setData] = useState<OrganiserData | null>(null)
  const [locked, setLocked] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const showing = useRef(false)
  const [notice, setNotice] = useState<{ text: string; bad: boolean } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  /** Shows a short message at the bottom of the screen. */
  const say = useCallback((text: string, bad = false) => {
    clearTimeout(timer.current)
    setNotice({ text, bad })
    timer.current = setTimeout(() => setNotice(null), bad ? 8000 : 4000)
  }, [])

  const load = useCallback(async () => {
    try {
      setData(await api<OrganiserData>('GET', 'organiser'))
      setLocked(null)
      setProblem('')
      showing.current = true
    } catch (error) {
      const status = error instanceof ApiError ? error.status : 0
      if (status === 401 || status === 503) {
        setData(null)
        setLocked(status === 503 ? message(error) : '')
        showing.current = true
      } else if (showing.current) say(message(error), true)
      // With nothing on screen yet, the page itself says what went wrong.
      else setProblem(message(error))
    }
  }, [say])

  useEffect(() => {
    void load()
    // New registrations should turn up on an open page by themselves.
    const refresh = () => {
      if (document.visibilityState === 'visible') void load()
    }
    const every = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(every)
      clearTimeout(timer.current)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [load])

  const value = useMemo<Organiser | null>(
    () =>
      data && {
        data,
        send: async <T,>(method: string, path: string, body?: unknown, done?: string | ((answer: T) => string)) => {
          try {
            const answer = await api<T>(method, `organiser/${path}`, body)
            await load()
            void reloadSite()
            if (done) say(typeof done === 'string' ? done : done(answer))
            return answer
          } catch (error) {
            if (error instanceof ApiError && error.status === 401) await load()
            say(message(error), true)
            throw error
          }
        },
      },
    [data, load, reloadSite, say],
  )

  return (
    <>
      {locked !== null ? (
        signIn(() => void load(), locked)
      ) : value ? (
        <Context.Provider value={value}>{children}</Context.Provider>
      ) : (
        problem && (
          <main id="main" className="wrap section load-failed">
            <h1 className="title">Organiser</h1>
            <p className="message">{problem}</p>
            <button type="button" className="btn" onClick={() => void load()}>
              Try again
            </button>
          </main>
        )
      )}
      <div className="notice-area" role="status">
        {notice && <p className={notice.bad ? 'notice-bar bad' : 'notice-bar'}>{notice.text}</p>}
      </div>
    </>
  )
}
