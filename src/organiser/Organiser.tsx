import { useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router'
import { Crest } from '../art/Crest'
import { TextInput } from '../components/TextInput'
import { api, message } from '../lib/api'
import { useTitle } from '../lib/tournament'
import { ActionButton } from './ActionButton'
import { OrganiserProvider, useOrganiser } from './context'
import { Draw } from './Draw'
import { EmailSetup } from './EmailSetup'
import { Matches } from './Matches'
import { SettingsForm } from './SettingsForm'
import { Teams } from './Teams'
import './organiser.css'

export default function Organiser() {
  useTitle('Organiser')
  return (
    <OrganiserProvider signIn={(onDone, problem) => <SignIn onDone={onDone} problem={problem} />}>
      <Area />
    </OrganiserProvider>
  )
}

function Area() {
  const { send } = useOrganiser()
  return (
    <>
      <header className="desk-top on-dark">
        <div className="wrap desk-bar">
          <Link to="/" className="nav-home" aria-label="Go to the public site">
            <Crest />
          </Link>
          <p className="desk-title">Organiser</p>
          <Link to="/">View site</Link>
          <ActionButton className="desk-out" onAct={() => send('POST', 'logout')}>
            Sign out
          </ActionButton>
        </div>
        <nav className="wrap desk-tabs" aria-label="Organiser">
          <NavLink to="/organiser" end>
            Teams
          </NavLink>
          <NavLink to="/organiser/draw">Draw</NavLink>
          <NavLink to="/organiser/matches">Matches</NavLink>
          <NavLink to="/organiser/settings">Settings</NavLink>
        </nav>
      </header>
      <main id="main" className="wrap desk">
        <Routes>
          <Route path="draw" element={<Draw />} />
          <Route path="matches" element={<Matches />} />
          <Route path="settings" element={<SettingsForm />} />
          <Route path="settings/email" element={<EmailSetup />} />
          <Route path="*" element={<Teams />} />
        </Routes>
      </main>
    </>
  )
}

function SignIn({ onDone, problem }: { onDone: () => void; problem: string }) {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!password) return setError('Enter the password.')
    setBusy(true)
    setError('')
    try {
      await api('POST', 'login', { password })
      onDone()
    } catch (failure) {
      setError(message(failure))
      setBusy(false)
    }
  }

  return (
    <main id="main" className="sign-in turf on-turf">
      <form onSubmit={submit} noValidate>
        <Crest />
        <h1 className="title">Organiser</h1>
        {problem && <p className="form-problem">{problem}</p>}
        <TextInput name="password" label="Password" type="password" autoComplete="current-password" value={password} onChange={setPassword} error={error} />
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Signing in' : 'Sign in'}
        </button>
        <Link to="/">Back to the site</Link>
      </form>
    </main>
  )
}
