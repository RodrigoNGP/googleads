'use client'
import { useState } from 'react'
import styles from './PeriodFilter.module.css'
import { DateParam } from '@/types'

interface Props {
  onApply: (param: DateParam, label: string) => void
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

  function handleChange(val: string) {
    setPeriod(val)
    if (val !== 'custom') {
      const found = PRESETS.find(p => p.value === val)!
      onApply({ date_preset: found.preset }, found.label)
    } else {
      const today = new Date().toISOString().slice(0, 10)
      const before = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10)
      setSince(before); setUntil(today)
    }
  }

  function applyCustom() {
    if (!since || !until) return alert('Selecione as duas datas.')
    if (since > until) return alert('A data inicial deve ser antes da data final.')
    const label = `${since.split('-').reverse().join('/')} – ${until.split('-').reverse().join('/')}`
    onApply({ time_range: JSON.stringify({ since, until }) }, label)
  }

  return (
    <div className={styles.wrap}>
      <select className={styles.select} value={period} onChange={e => handleChange(e.target.value)}>
        {PRESETS.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
      </select>
      {period === 'custom' && (
        <div className={styles.customWrap}>
          <input type="date" className={styles.dateInput} value={since} onChange={e => setSince(e.target.value)} />
          <span className={styles.sep}>até</span>
          <input type="date" className={styles.dateInput} value={until} onChange={e => setUntil(e.target.value)} />
          <button className={styles.applyBtn} onClick={applyCustom}>Aplicar</button>
        </div>
      )}
    </div>
  )
}
