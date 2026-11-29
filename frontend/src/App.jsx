import { useEffect, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import LoginPage from './pages/LoginPage'
import WelcomePage from './pages/WelcomePage'
import LinkedSpecialistsPage from './pages/LinkedSpecialistsPage'
import ChildListPage from './pages/ChildListPage'
import TasksPage from './pages/TasksPage'
import ChildTasksPage from './pages/ChildTasksPage'
import EntriesPage from './pages/EntriesPage'
import WeeklyView from './pages/WeeklyView'
import StatsPanel from './pages/StatsPanel'
import DocumentsPage from './pages/DocumentsPage'
import Layout from './components/Layout'
import ProtectedRoute from './components/ProtectedRoute'
import { login, getMe, TOKEN_KEY, SESSION_EXPIRED_EVENT } from './api'

export default function App() {
  const [user, setUser] = useState(null)
  const [checking, setChecking] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY)))
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const token = localStorage.getItem(TOKEN_KEY)
    if (!token) return

    getMe(token)
      .then((me) => setUser(me))
      .catch(() => localStorage.removeItem(TOKEN_KEY))
      .finally(() => setChecking(false))
  }, [])

  useEffect(() => {
    function handleExpired() {
      setUser(null)
      setNotice('Oturumunuzun süresi doldu, lütfen tekrar giriş yapın.')
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, handleExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handleExpired)
  }, [])

  async function handleLogin(email, password) {
    const data = await login(email, password)
    setNotice('')
    localStorage.setItem(TOKEN_KEY, data.token)
    setUser(data.user)
  }

  function handleLogout() {
    localStorage.removeItem(TOKEN_KEY)
    setUser(null)
  }

  if (checking) {
    return <p className="loading">Yükleniyor…</p>
  }

  if (!user) {
    return <LoginPage onLogin={handleLogin} notice={notice} />
  }

  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout user={user} onLogout={handleLogout} />}>
          <Route index element={<WelcomePage user={user} />} />
          <Route
            path="specialists"
            element={
              <ProtectedRoute user={user} roles={['parent']}>
                <LinkedSpecialistsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="children"
            element={
              <ProtectedRoute user={user} roles={['specialist']}>
                <ChildListPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="tasks"
            element={
              <ProtectedRoute user={user} roles={['parent', 'specialist']}>
                <TasksPage user={user} />
              </ProtectedRoute>
            }
          />
          <Route
            path="entries"
            element={
              <ProtectedRoute user={user} roles={['parent', 'specialist']}>
                <EntriesPage user={user} />
              </ProtectedRoute>
            }
          />
          <Route
            path="my-tasks"
            element={
              <ProtectedRoute user={user} roles={['child']}>
                <ChildTasksPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="schedule"
            element={
              <ProtectedRoute user={user} roles={['parent', 'specialist', 'child']}>
                <WeeklyView user={user} />
              </ProtectedRoute>
            }
          />
          <Route
            path="stats"
            element={
              <ProtectedRoute user={user} roles={['parent', 'specialist']}>
                <StatsPanel />
              </ProtectedRoute>
            }
          />
          <Route
            path="documents"
            element={
              <ProtectedRoute user={user} roles={['parent', 'specialist']}>
                <DocumentsPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
