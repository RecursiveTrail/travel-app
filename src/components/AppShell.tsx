import { Outlet, useLocation } from 'react-router-dom'
import { useEffect } from 'react'
import { BottomNav } from './BottomNav'

export function AppShell() {
  const { pathname } = useLocation()
  const reels = pathname.startsWith('/watch')

  useEffect(() => {
    document.body.classList.toggle('reels-mode', reels)
    return () => document.body.classList.remove('reels-mode')
  }, [reels])

  return (
    <div className={`app-shell${reels ? ' reels' : ''}`}>
      <Outlet />
      <BottomNav />
    </div>
  )
}
