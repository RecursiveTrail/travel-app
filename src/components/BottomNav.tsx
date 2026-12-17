import { NavLink, useLocation } from 'react-router-dom'

const links = [
  { to: '/', label: 'Home', end: true },
  { to: '/log', label: 'Log' },
  { to: '/places', label: 'Places' },
  { to: '/watch', label: 'Watch' },
]

export function BottomNav() {
  const { pathname } = useLocation()
  const reels = pathname.startsWith('/watch')

  return (
    <nav className={`bottom-nav${reels ? ' reels-nav' : ''}`} aria-label="Main">
      {links.map((link) => (
        <NavLink key={link.to} to={link.to} end={link.end} className={({ isActive }) => (isActive ? 'active' : undefined)}>
          {link.label}
        </NavLink>
      ))}
    </nav>
  )
}
