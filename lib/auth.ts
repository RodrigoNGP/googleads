import { Session } from '@/types'

const KEY = 'ngp_session'

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = sessionStorage.getItem(KEY)
    if (!raw) return null
    const s: Session = JSON.parse(raw)
    if (s.expires && new Date(s.expires) < new Date()) {
      clearSession()
      return null
    }
    return s
  } catch {
    return null
  }
}

export function setSession(data: Session) {
  sessionStorage.setItem(KEY, JSON.stringify(data))
}

export function clearSession() {
  sessionStorage.removeItem(KEY)
  sessionStorage.removeItem('ngp_viewing_account')
  sessionStorage.removeItem('ngp_viewing_name')
}

export function isAuthenticated(): boolean {
  return getSession()?.auth === '1'
}
