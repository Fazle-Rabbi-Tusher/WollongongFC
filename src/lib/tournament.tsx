import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { priceAt, type Price } from '../../shared/fees'
import { sydneyDate } from '../../shared/format'
import { DEFAULT_SETTINGS, publicSettings } from '../../shared/settings'
import type { PublicData, PublicSettings, PublicTeam } from '../../shared/types'
import { api } from './api'

interface Tournament {
  settings: PublicSettings
  teams: PublicTeam[]
  held: number
  matches: PublicData['matches']
  /** False until the first answer, so pages never show built-in details that may be out of date. */
  ready: boolean
  /** The first answer never came. */
  failed: boolean
  price: Price
  /** Places nobody has registered for yet. */
  open: number
  canRegister: boolean
  reload: () => Promise<void>
}

const EMPTY: PublicData = { settings: publicSettings(DEFAULT_SETTINGS), teams: [], held: 0, matches: [] }
const Context = createContext<Tournament | null>(null)

export function TournamentProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<PublicData | null>(null)
  const [failed, setFailed] = useState(false)
  const [now, setNow] = useState(() => new Date())
  const loaded = useRef(0)

  const reload = useCallback(async () => {
    loaded.current = Date.now()
    try {
      setData(await api<PublicData>('GET', 'tournament'))
      setFailed(false)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => {
    void reload()
    // Scores change through the day, so an open page keeps itself fresh.
    const refresh = () => {
      setNow(new Date())
      if (document.visibilityState === 'visible' && Date.now() - loaded.current > 55_000) void reload()
    }
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [reload])

  const value = useMemo<Tournament>(() => {
    const { teams, held, matches } = data ?? EMPTY
    // Just after an update, a stored answer may still lack the newest settings.
    const settings = { ...EMPTY.settings, ...data?.settings }
    const open = Math.max(0, settings.maxTeams - teams.length - held)
    const over = settings.date !== '' && sydneyDate(now) > settings.date
    const lost = failed && data === null
    return {
      settings,
      teams,
      held,
      matches,
      ready: data !== null,
      failed: lost,
      price: priceAt(settings, now),
      open,
      canRegister: settings.registrationOpen && open > 0 && !over && !lost,
      reload,
    }
  }, [data, failed, now, reload])

  return <Context value={value}>{children}</Context>
}

export function useTournament(): Tournament {
  const value = useContext(Context)
  if (!value) throw new Error('useTournament needs a TournamentProvider')
  return value
}

export function useTitle(title: string) {
  const { settings } = useTournament()
  useEffect(() => {
    document.title = title ? `${title} | ${settings.name}` : settings.name
  }, [title, settings.name])
}
