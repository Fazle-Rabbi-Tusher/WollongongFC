import { lazy, Suspense, useEffect } from 'react'
import { Outlet, Route, Routes, useLocation } from 'react-router'
import { Bar, Footer } from './components/Frame'
import { Entry } from './pages/Entry'
import { Fixtures } from './pages/Fixtures'
import { Home } from './pages/Home'
import { NotFound } from './pages/NotFound'
import { Register } from './pages/Register'
import { Rules } from './pages/Rules'
import { Stats } from './pages/Stats'
import { TablePage } from './pages/TablePage'
import { Team } from './pages/Team'
import { Teams } from './pages/Teams'
import { Terms } from './pages/Terms'

// Only organisers need this part, so nobody else downloads it.
const Organiser = lazy(() => import('./organiser/Organiser'))

function Site() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return (
    <>
      <Bar />
      <Outlet />
      <Footer />
    </>
  )
}

export function App() {
  return (
    <Routes>
      <Route element={<Site />}>
        <Route index element={<Home />} />
        <Route path="table" element={<TablePage />} />
        <Route path="fixtures" element={<Fixtures />} />
        <Route path="stats" element={<Stats />} />
        <Route path="teams" element={<Teams />} />
        <Route path="teams/:id" element={<Team />} />
        <Route path="register" element={<Register />} />
        <Route path="entry/:key" element={<Entry />} />
        <Route path="rules" element={<Rules />} />
        <Route path="terms" element={<Terms />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route
        path="organiser/*"
        element={
          <Suspense fallback={null}>
            <Organiser />
          </Suspense>
        }
      />
    </Routes>
  )
}
