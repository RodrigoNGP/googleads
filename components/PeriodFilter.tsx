'use client'
import { useState } from 'react'
import styles from './PeriodFilter.module.css'
import { DateParam } from '@/types'

interface Props {
  onApply: (main: DateParam, mainLabel: string, cmp?: DateParam, cmpLabel?: string) => void
}

const PRESETS = [
  { value: 'last30', label: 'Últimos 30 dias', preset: 'last_30d' },
  { value: 'today', label: 'Hoje', preset: 'today' },
  { value: 'yesterday', label: 'Ontem', preset: 'yesterday' },
  { value: 'last7', label: 'Últimos 7 dias', preset: 'last_7d' },
  { value: 'thismonth', label: 'Este mês', preset: 'this_month' },
  { value: 'lastmonth', label: 'Mês anterior', preset: 'last_month' },
  { value: 'last90', label: 'Últimos 90 dias', preset: 'last_90d' },
  { value: 'custom', label: '📅 Personalizado', preset: '' },
]

export default function PeriodFilter({ onApply }: Props) {
  const [period, setPeriod] = useState('last30')
  const [since, setSince] = useState('')
  const [until, setUntil] = useState('')

  const [compareEnabled, setCompareEnabled] = useState(false)
  const [cmpPeriod, setCmpPeriod] = useState('lastmonth')
  const [cmpSince, setCmpSince] = useState('')
  const [cmpUntil, setCmpUntil] = useState('')

  function getMainDp(): { dp: DateParam; label: string } | null {
    if (period === 'custom') return null
    const found = PRESETS.find(p => p.value === period)!
    return { dp: { date_preset: found.preset }, label: found.label }
  }

  function getCmpDp(): { dp: DateParam; label: string } | null {
    if (!compareEnabled || cmpPeriod === 'custom') return null
    const found = PRESETS.find(p => p.value === cmpPeriod)!
    return { dp: { date_preset: found.preset }, label: found.label }
  }

  function handleMainChange(val: string) {
    setPeriod(val)
    if (val === 'custom') {
      const today = new Date().toISOString().slice(0, 10)
      const before = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
      setSince(before); setUntil(today)
      return
    }
    const found = PRESETS.find(p => p.value === val)!
    const cmp = compareEnabled ? getCmpDpFromPeriod(cmpPeriod) : undefined
    onApply({ date_preset: found.preset }, found.label, cmp?.dp, cmp?.label)
  }

  function getCmpDpFromPeriod(val: string): { dp: DateParam; label: string } | undefined {
    if (val === 'custom') return undefined
    const found = PRESETS.find(p => p.value === val)!
    return { dp: { date_preset: found.preset }, label: found.label }
  }

  function applyCustomMain() {
    if (!since || !until) return alert('Selecione as duas datas.')
    if (since > until) return alert('A data inicial deve ser antes da data final.')
    const label = `${since.split('-').reverse().join('/')} – ${until.split('-').reverse().join('/')}`
    const cmp = compareEnabled ? getCmpDp() : undefined
    onApply({ time_range: JSON.stringify({ since, until }) }, label, cmp?.dp, cmp?.label)
  }

  function handleCmpChange(val: string) {
    setCmpPeriod(val)
    if (val === 'custom') {
      const today = new Date().toISOString().slice(0, 10)
      const before = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
      setCmpSince(before); setCmpUntil(today)
      return
    }
    const main = getMainDp()
    if (!main) return
    const found = PRESETS.find(p => p.value === val)!
    onApply(main.dp, main.label, { date_preset: found.preset }, found.label)
  }

  function applyCustomCmp() {
    if (!cmpSince || !cmpUntil) return alert('Selecione as duas datas de comparação.')
    if (cmpSince > cmpUntil) return alert('A data inicial deve ser antes da data final.')
    const main = getMainDp()
    if (!main) return alert('Aplique o período principal primeiro.')
    const cmpLabel = `${cmpSince.split('-').reverse().join('/')} – ${cmpUntil.split('-').reverse().join('/')}`
    onApply(main.dp, main.label, { time_range: JSON.stringify({ since: cmpSince, until: cmpUntil }) }, cmpLabel)
  }

  function toggleCompare() {
    const next = !compareEnabled
    setCompareEnabled(next)
    const main = getMainDp()
    if (!main) return
    if (!next) {
      onApply(main.dp, main.label)
    } else {
      const cmp = getCmpDpFromPeriod(cmpPeriod)
      onApply(main.dp, main.label, cmp?.dp, cmp?.label)
    }
  }

  return (
    <div className={styles.wrap}>
      <select className={styles.select} value={period} onChange={e => handleMainChange(e.target.value)}>
        {PRESETS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>
      {period === 'custom' && (
        <div className={styles.customWrap}>
          <input type="date" className={styles.dateInput} value={since} onChange={e => setSince(e.target.value)} />
          <span className={styles.sep}>até</span>
          <input type="date" className={styles.dateInput} value={until} onChange={e => setUntil(e.target.value)} />
          <button className={styles.applyBtn} onClick={applyCustomMain}>Aplicar</button>
        </div>
      )}
      <button
        className={`${styles.compareBtn} ${compareEnabled ? styles.compareBtnActive : ''}`}
        onClick={toggleCompare}
      >
        ⟷ {compareEnabled ? 'Comparando' : 'Comparar'}
      </button>
      {compareEnabled && (
        <div className={styles.cmpSection}>
          <span className={styles.cmpVs}>vs.</span>
          <select className={styles.select} value={cmpPeriod} onChange={e => handleCmpChange(e.target.value)}>
            {PRESETS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
          {cmpPeriod === 'custom' && (
            <div className={styles.customWrap}>
              <input type="date" className={styles.dateInput} value={cmpSince} onChange={e => setCmpSince(e.target.value)} />
              <span className={styles.sep}>até</span>
              <input type="date" className={styles.dateInput} value={cmpUntil} onChange={e => setCmpUntil(e.target.value)} />
              <button className={styles.applyBtn} onClick={applyCustomCmp}>Aplicar</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
