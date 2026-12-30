import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, useLocation, useNavigate } from 'react-router'
import { COOKIE, createApi } from '../server/api'
import { createSession } from '../server/auth'
import { memoryStore } from '../server/store'
import { App } from '../src/App'
import { server } from '../src/lib/api'
import { ownEntry } from '../src/lib/browser'
import { TournamentProvider } from '../src/lib/tournament'
import '../src/styles/base.css'
import './demo.css'
import { addTeams, playMatchDay, type Call } from './sample'

type Stage = 'open' | 'day'
type Saved = [key: string, value: string][]

/** Kept by the page's host while it swaps in a newer version of the preview. */
interface Kept {
  stage?: Stage
  path?: string
  open?: Saved
  day?: Saved
}
interface Hot {
  data?: Kept
  ready?: (start: (kept: Kept) => void) => void
  snapshot?: (read: () => Kept) => void
}

const PASSWORD = 'not a secret: the preview lets anyone in'

/** The site's real server code, running in the page on made-up teams. */
async function startCup(stage: Stage, saved?: Saved) {
  const data = new Map(saved)
  const api = createApi({ store: memoryStore(data), password: PASSWORD, mailer: null })
  const signIn = async () => `${COOKIE}=${(await createSession(PASSWORD, new Date())).value}`
  let session = await signIn()

  const send = async (path: string, init: RequestInit = {}) => {
    if (path === '/api/login') {
      session = await signIn()
      return Response.json({ ok: true })
    }
    const request = new Request(`${server.origin}${path}`, init)
    // Scripts may not set a request's cookies, so the session is handed over beside it.
    const headers = { get: (name: string) => (name === 'cookie' ? session : request.headers.get(name)) }
    const { url, method } = request
    const response = await api({ url, method, headers, text: () => request.text() } as Request, { waitUntil: () => {} })
    if (path === '/api/organiser/logout') session = ''
    return response
  }

  if (!saved) {
    const call: Call = async (method, path, body) =>
      (
        await send(`/api/${path}`, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: body === undefined ? undefined : JSON.stringify(body),
        })
      ).json()
    await call('PUT', 'organiser/settings', {
      payId: 'payid@example.com',
      bsb: '000-000',
      accountNumber: '12345678',
      payIdName: 'Sample Organisers',
      contactEmail: 'organisers@example.com',
    })
    if (stage === 'open') await addTeams(call, 9, 7)
    else await playMatchDay(call, await addTeams(call, 12, 12))
  }
  return { data, send }
}

/** "/teams/ab12" is "#teams-ab12" in the address, so Back works and a view can be linked to. */
const VIEWS = ['', 'table', 'fixtures', 'stats', 'teams', 'register', 'rules', 'terms', 'organiser']
const toHash = (path: string) => path.slice(1).replace('/', '-')
function fromHash() {
  const [view = '', ...rest] = location.hash.slice(1).split('-')
  return VIEWS.includes(view) ? `/${[view, rest.join('-')].filter(Boolean).join('/')}` : null
}

interface PreviewProps {
  cups: Record<Stage, Awaited<ReturnType<typeof startCup>>>
  kept: Kept
  hot?: Hot
}

function Preview({ cups, kept, hot }: PreviewProps) {
  const [stage, setStage] = useState<Stage>(kept.stage ?? 'open')
  const [path, setPath] = useState(kept.path ?? fromHash() ?? '/')
  const [note, setNote] = useState('')
  server.send = cups[stage].send

  useEffect(() => {
    hot?.snapshot?.(() => ({ stage, path, open: [...cups.open.data], day: [...cups.day.data] }))
  }, [cups, hot, path, stage])

  useEffect(() => {
    // The page a preview is shown in cannot save files.
    HTMLAnchorElement.prototype.click = () => setNote('The spreadsheet downloads on the real site.')
    const onClick = ({ target }: MouseEvent) => {
      if (/link|share/i.test((target as Element).closest('.copy')?.textContent ?? '')) {
        setNote(`On the real site, the link has your own address in place of ${new URL(server.origin).host}.`)
      }
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
  useEffect(() => {
    if (!note) return
    const timer = setTimeout(() => setNote(''), 4000)
    return () => clearTimeout(timer)
  }, [note])

  const change = (next: Stage) => {
    ownEntry.clear()
    // One team's page only exists in its own stage.
    if (/^\/(entry|teams)\/|^\/register/.test(path)) setPath('/')
    setStage(next)
  }

  return (
    <MemoryRouter key={stage} initialEntries={[path]}>
      <Bar stage={stage} onStage={change} onPath={setPath} />
      <TournamentProvider>
        <App />
      </TournamentProvider>
      <div className="demo-note" role="status">
        {note && <p>{note}</p>}
      </div>
    </MemoryRouter>
  )
}

interface BarProps {
  stage: Stage
  onStage: (stage: Stage) => void
  onPath: (path: string) => void
}

function Bar({ stage, onStage, onPath }: BarProps) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const inside = pathname.startsWith('/organiser')

  useEffect(() => {
    onPath(pathname)
    if (!pathname.startsWith('/entry') && toHash(pathname) !== location.hash.slice(1)) location.hash = toHash(pathname)
  }, [onPath, pathname])
  useEffect(() => {
    const follow = () => {
      const path = fromHash()
      if (path && path !== pathname) void navigate(path)
    }
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [navigate, pathname])
  useEffect(() => {
    // A new tab would open outside the preview.
    const stay = (event: MouseEvent) => {
      const path = (event.target as Element).closest('a[target="_blank"]')?.getAttribute('href')
      if (!path?.startsWith('/')) return
      event.preventDefault()
      void navigate(path)
    }
    document.addEventListener('click', stay)
    return () => document.removeEventListener('click', stay)
  }, [navigate])

  return (
    <aside className="demo-bar" aria-label="Preview">
      <p>
        <strong>Preview with sample teams.</strong> Nothing is saved.
      </p>
      <div className="demo-stage" role="group" aria-label="Stage of the cup">
        <button type="button" aria-pressed={stage === 'open'} onClick={() => onStage('open')}>
          Sign-ups open
        </button>
        <button type="button" aria-pressed={stage === 'day'} onClick={() => onStage('day')}>
          Match day
        </button>
      </div>
      <button type="button" onClick={() => void navigate(inside ? '/' : '/organiser')}>
        {inside ? 'Public site' : 'Organiser area'}
      </button>
    </aside>
  )
}

async function start(given?: Kept | null) {
  const kept = given ?? {}
  server.origin = 'https://your-site.example'
  ownEntry.clear()
  const [open, day] = await Promise.all([startCup('open', kept.open), startCup('day', kept.day)])
  createRoot(document.getElementById('root')!).render(<Preview cups={{ open, day }} kept={kept} hot={hot} />)
}

const hot = (window as { claude?: { hot?: Hot } }).claude?.hot
if (hot?.ready) hot.ready((kept) => void start(kept))
else void start(hot?.data)
