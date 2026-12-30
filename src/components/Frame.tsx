import type { ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { formatDate, formatTimeRange } from '../../shared/format'
import { Crest } from '../art/Crest'
import { server } from '../lib/api'
import { ownEntry } from '../lib/browser'
import { useTournament } from '../lib/tournament'
import { CopyButton } from './CopyButton'
import './frame.css'

/** The turf at the top of every page, with the navigation on it. */
export function Top({ children, className = '' }: { children: ReactNode; className?: string }) {
  const { settings, ready, canRegister } = useTournament()
  const { pathname } = useLocation()
  const entry = ownEntry.read()
  return (
    <header className={`top turf on-turf ${className}`}>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <nav className="nav wrap" aria-label="Main">
        <Link to="/" className="nav-home" aria-label={`${settings.name}, home`}>
          <Crest />
        </Link>
        <div className="nav-links">
          <NavLink to="/table">Table</NavLink>
          <NavLink to="/fixtures">Fixtures</NavLink>
          <NavLink to="/teams">Teams</NavLink>
        </div>
        {entry
          ? !pathname.startsWith('/entry') && (
              <Link to={`/entry/${entry}`} className="btn light small nav-register">
                Your team
              </Link>
            )
          : canRegister &&
            pathname !== '/register' && (
              <Link to="/register" className="btn light small nav-register" data-ready={ready}>
                <span>
                  Register<span className="nav-more"> your team</span>
                </span>
              </Link>
            )}
      </nav>
      {children}
    </header>
  )
}

interface PageTopProps {
  title: string
  /** Adds a button that shares this page's address. Leave it off private pages. */
  share?: boolean
  children?: ReactNode
}

/** The top of an inner page: a big title with the poster's white line running past it. */
export function PageTop({ title, share = false, children }: PageTopProps) {
  const { pathname } = useLocation()
  return (
    <Top className="page-top">
      <div className="page-line" aria-hidden="true" />
      <div className="wrap page-title">
        <h1 className="title">{title}</h1>
        {children && <div className="page-intro">{children}</div>}
        {share && (
          <div className="page-share">
            <CopyButton share label="Share" text={server.origin + pathname} />
          </div>
        )}
      </div>
    </Top>
  )
}

export function Footer() {
  const { settings, ready } = useTournament()
  const { contactEmail, contactInstagram, terms } = settings
  return (
    <footer className="footer on-dark">
      <div className="wrap footer-in">
        <Crest className="footer-crest" />
        <div className="footer-event" data-ready={ready}>
          <p className="footer-name">{settings.name}</p>
          <p>{formatDate(settings.date)}</p>
          <p>{[formatTimeRange(settings.startTime, settings.endTime), settings.venue].filter(Boolean).join(', ')}</p>
        </div>
        <ul className="footer-links">
          {contactInstagram && (
            <li>
              <a href={`https://www.instagram.com/${contactInstagram}/`}>Instagram @{contactInstagram}</a>
            </li>
          )}
          {contactEmail && (
            <li>
              <a href={`mailto:${contactEmail}`}>{contactEmail}</a>
            </li>
          )}
          <li>
            <Link to="/rules">Game rules</Link>
          </li>
          {terms && (
            <li>
              <Link to="/terms">Terms and conditions</Link>
            </li>
          )}
          <li>
            <Link to="/organiser">Organiser sign in</Link>
          </li>
        </ul>
      </div>
    </footer>
  )
}
