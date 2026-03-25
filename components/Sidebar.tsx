'use client'
import styles from './Sidebar.module.css'
import { useRouter, usePathname } from 'next/navigation'
import { clearSession, getSession } from '@/lib/auth'
import { SURL, ANON } from '@/lib/constants'

const LogoIcon = () => (
  <svg viewBox="0 0 24 24" fill="white" width={18} height={18}>
    <path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm14 3a4 4 0 110-8 4 4 0 010 8z"/>
  </svg>
)

interface NavItem { icon: string; label: string; href: string }

const ngpNav: NavItem[] = [
  { icon: '⊞', label: 'Resumo', href: '/dashboard' },
  { icon: '📋', label: 'Campanhas', href: '/dashboard?tab=campanhas' },
  { icon: '📊', label: 'Gráficos', href: '/dashboard?tab=graficos' },
  { icon: '📄', label: 'Relatório', href: '/relatorio' },
]

export default function Sidebar() {
  const router = useRouter()
  const pathname = usePathname()
  const sess = getSession()

  async function doLogout() {
    if (!confirm('Deseja sair?')) return
    const s = getSession()
    if (s?.session) {
      fetch(`${SURL}/functions/v1/logout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` },
        body: JSON.stringify({ token: s.session }),
      }).catch(() => {})
    }
    clearSession()
    router.replace('/login')
  }

  const initials = sess?.user?.slice(0, 2).toUpperCase() || 'NG'

  return (
    <aside className={styles.sidebar}>
      <div className={styles.logo}>
        <div className={styles.logoMark}><LogoIcon /></div>
        <div>
          <div className={styles.logoText}>NGP <span>Dashboard</span></div>
          <div className={styles.roleLabel}>NGP Admin</div>
        </div>
      </div>

      <nav className={styles.nav}>
        <div className={styles.navLabel}>VISÃO GERAL</div>
        {ngpNav.map(item => (
          <button
            key={item.href}
            className={`${styles.navItem} ${pathname === item.href.split('?')[0] ? styles.active : ''}`}
            onClick={() => router.push(item.href)}
          >
            <span>{item.icon}</span>
            {item.label}
          </button>
        ))}
        <div className={styles.navLabel} style={{ marginTop: 12 }}>PLATAFORMAS</div>
      </nav>

      <div className={styles.footer}>
        <div className={styles.userBlock}>
          <div className={styles.userInfo}>
            <div className={styles.avatar}>{initials}</div>
            <div>
              <div className={styles.userName}>{sess?.user || 'NGP'}</div>
              <div className={styles.userRole}>Acesso total</div>
            </div>
          </div>
          <button className={styles.btnLogout} onClick={doLogout} title="Sair">⏻</button>
        </div>
      </div>
    </aside>
  )
}
