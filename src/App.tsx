import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppShell } from './components/AppShell'
import { CreditsPage } from './pages/CreditsPage'
import { HomePage } from './pages/HomePage'
import { LogPage } from './pages/LogPage'
import { PlacesPage } from './pages/PlacesPage'
import { WatchPage } from './pages/WatchPage'

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}>
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="log" element={<LogPage />} />
          <Route path="places" element={<PlacesPage />} />
          <Route path="watch" element={<WatchPage />} />
          <Route path="credits" element={<CreditsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
