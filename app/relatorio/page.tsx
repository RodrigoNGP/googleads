'use client'
import { useState, useEffect, useRef, useCallback, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { metaCall } from '@/lib/meta'
import { SURL, ANON } from '@/lib/constants'
import styles from './relatorio.module.css'

const uid = () => Math.random().toString(36).slice(2, 9)
const SK = 'ngp_rel_v4'

interface Metrica { id: string; nome: string; meta: string; resultado: string; semAnt: string; vsPercent: string; cor: string }
interface Criativo { id: string; nome: string; chips: { id: string; label: string; val: string }[]; porqueGanha: string; img: string }
interface Acao { acao: string; motivo: string }

const defaultMetricas = (): Metrica[] => [
  { id: uid(), nome: 'Investimento', meta: '', resultado: '', semAnt: '', vsPercent: '', cor: '' },
  { id: uid(), nome: 'Leads / Vendas', meta: '', resultado: '', semAnt: '', vsPercent: '', cor: '' },
  { id: uid(), nome: 'CPL / CPA / ROAS', meta: '', resultado: '', semAnt: '', vsPercent: '', cor: '' },
  { id: uid(), nome: 'Alcance', meta: '', resultado: '', semAnt: '', vsPercent: '', cor: '' },
]

const defaultCriativo = (): Criativo => ({
  id: uid(), nome: '',
  chips: [{ id: uid(), label: 'Invest. R$', val: '' }, { id: uid(), label: 'CTR', val: '' }, { id: uid(), label: 'CPR', val: '' }],
  porqueGanha: '', img: '',
})

interface ReportData {
  cliente: string; gestor: string; periodo: string; linkReportei: string; resumo: string
  showMeta: boolean; metricas: Metrica[]; criativos: Criativo[]
  acoes: Acao[]; passos: string[]; clienteUsername: string
}

const defaultData = (): ReportData => ({
  cliente: '', gestor: '', periodo: '', linkReportei: '', resumo: '',
  showMeta: true, metricas: defaultMetricas(),
  criativos: [defaultCriativo(), defaultCriativo()],
  acoes: [{ acao: '', motivo: '' }, { acao: '', motivo: '' }, { acao: '', motivo: '' }],
  passos: ['', ''], clienteUsername: '',
})

// ── Componente interno — isolado para uso do useSearchParams ──────────────────
function RelatorioContent() {
  const router = useRouter()
  const params = useSearchParams()
  const sess = getSession()
  const [D, setD] = useState<ReportData>(defaultData())
  const [cloudId, setCloudId] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const [view, setView] = useState<'form' | 'preview'>('form')
  const [ngpClientes, setNgpClientes] = useState<{ username: string; nome: string; meta_account_id?: string }[]>([])
  const [showImport, setShowImport] = useState(false)
  const [importPeriod, setImportPeriod] = useState('last_7d')
  const [importSince, setImportSince] = useState('')
  const [importUntil, setImportUntil] = useState('')
  const [importMsg, setImportMsg] = useState('')
  const [importing, setImporting] = useState(false)
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const isNgp = sess?.role === 'ngp'

  useEffect(() => {
    const id = params.get('id')
    if (id) { loadFromCloud(id); return }
    if (!sess || sess.auth !== '1') { router.replace('/login?returnUrl=' + encodeURIComponent('/relatorio')); return }
    loadLocal()
    if (sess.role === 'ngp') loadNgpClientes()
  }, [])

  function loadLocal() {
    try {
      const r = localStorage.getItem(SK)
      if (r) setD(JSON.parse(r))
    } catch { /* ignore */ }
  }

  async function loadNgpClientes() {
    if (!sess?.session) return
    try {
      const r = await fetch(`${SURL}/functions/v1/get-ngp-data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${sess.session}` },
        body: JSON.stringify({ session_token: sess.session }),
      })
      const d = await r.json()
      setNgpClientes(d.clientes || [])
    } catch { /* ignore */ }
  }

  async function loadFromCloud(id: string) {
    try {
      // Usa session token se disponível, senão anon (leitura pública de relatório compartilhado)
      const authToken = sess?.session || ANON
      const r = await fetch(`${SURL}/rest/v1/relatorios?id=eq.${encodeURIComponent(id)}&select=id,dados`, {
        headers: { apikey: ANON, Authorization: `Bearer ${authToken}` },
      })
      const rows = await r.json()
      if (!rows?.[0]) return
      setD(rows[0].dados)
      setCloudId(id)
    } catch { /* ignore */ }
  }

  const update = useCallback((fn: (prev: ReportData) => ReportData) => {
    setD(prev => {
      const next = fn(prev)
      localStorage.setItem(SK, JSON.stringify(next))
      setSaved(true)
      if (savedTimer.current) clearTimeout(savedTimer.current)
      savedTimer.current = setTimeout(() => setSaved(false), 2000)
      return next
    })
  }, [])

  async function saveToCloud() {
    if (!sess?.session) { alert('Sessão expirada. Faça login novamente.'); return }
    try {
      // Sempre usa a Edge Function save-relatorio — nunca REST direto
      const res = await fetch(`${SURL}/functions/v1/save-relatorio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${sess.session}` },
        body: JSON.stringify({
          session_token:    sess.session,
          cloudId:          cloudId || undefined,
          dados:            D,
          titulo:           D.cliente || '',
          periodo:          D.periodo || '',
        }),
      })
      const result = await res.json()
      if (!res.ok || result.error) throw new Error(result.error || 'Erro ao salvar.')
      if (result.id && !cloudId) setCloudId(result.id)
      const id = cloudId || result.id
      if (id) {
        const link = `${window.location.origin}/relatorio?id=${id}`
        navigator.clipboard?.writeText(link).catch(() => {})
        alert(`✓ Salvo! Link copiado:\n${link}`)
      }
    } catch (e: unknown) {
      alert('Erro ao salvar: ' + (e instanceof Error ? e.message : 'Tente novamente'))
    }
  }

  async function doImport() {
    setImporting(true); setImportMsg('')
    try {
      const cliente = ngpClientes.find(c => c.username === D.clienteUsername)
      const accountId = cliente?.meta_account_id
      if (!accountId) throw new Error('Cliente sem conta Meta configurada.')
      const fields = 'spend,reach,actions,action_values,purchase_roas'
      let dpCur: Record<string, string>, dpPrev: Record<string, string>
      if (importPeriod === 'custom') {
        if (!importSince || !importUntil) throw new Error('Selecione as duas datas.')
        dpCur = { time_range: JSON.stringify({ since: importSince, until: importUntil }) }
        const days = Math.round((new Date(importUntil).getTime() - new Date(importSince).getTime()) / 86400000)
        const ps = new Date(importSince); ps.setDate(ps.getDate() - days - 1)
        const pu = new Date(importSince); pu.setDate(pu.getDate() - 1)
        dpPrev = { time_range: JSON.stringify({ since: ps.toISOString().slice(0, 10), until: pu.toISOString().slice(0, 10) }) }
      } else {
        dpCur = { date_preset: importPeriod }
        const pm: Record<string, string> = { last_7d: 'last_14d', last_14d: 'last_28d', last_30d: 'last_90d', this_month: 'last_month', last_month: 'last_month' }
        dpPrev = { date_preset: pm[importPeriod] || 'last_14d' }
      }

      const [curR, prevR] = await Promise.all([
        metaCall('{account_id}/insights', { fields, ...dpCur }, accountId),
        metaCall('{account_id}/insights', { fields, ...dpPrev }, accountId),
      ])

      const parse = (ins: Record<string, unknown> | null) => {
        if (!ins) return null
        const actions = (ins.actions as { action_type: string; value: string }[]) || []
        const av = (ins.action_values as { action_type: string; value: string }[]) || []
        const spend = parseFloat(String(ins.spend || 0))
        const reach = parseInt(String(ins.reach || 0))
        const conv = Math.round(parseFloat(actions.find(a => a.action_type?.includes('messaging'))?.value || '0'))
        const leads = Math.round(parseFloat(actions.find(a => a.action_type === 'lead')?.value || '0'))
        const purch = Math.round(parseFloat(actions.find(a => a.action_type === 'purchase')?.value || '0'))
        const purVal = parseFloat(av.find(a => a.action_type === 'purchase')?.value || '0')
        const roasArr = (ins.purchase_roas as { value: string }[]) || []
        let roas = roasArr.length ? parseFloat(roasArr[0].value) : 0
        if (!roas && purVal > 0 && spend > 0) roas = purVal / spend
        const fmtBRL = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        const fmtR = (n: number) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1) + 'k' : String(n)
        const res = purch || leads || conv
        const tipoRes = purch ? 'compras' : leads ? 'leads' : 'conv'
        let cpl = '—'
        if (purch && roas > 0) cpl = roas.toFixed(2) + 'x ROAS'
        else if ((leads || conv) && spend > 0) cpl = fmtBRL(spend / (leads || conv))
        return { spendFmt: fmtBRL(spend), reachFmt: fmtR(reach), resultadoFmt: `${res.toLocaleString('pt-BR')} ${tipoRes}`, cplFmt: cpl }
      }

      const cur = parse(curR.data?.[0] || null)
      const prev = parse(prevR.data?.[0] || null)
      if (!cur) throw new Error('Nenhum dado encontrado no período.')

      update(prev2 => ({
        ...prev2,
        metricas: prev2.metricas.map(m => {
          const n = m.nome.toLowerCase()
          if (n.includes('invest')) return { ...m, resultado: cur.spendFmt, semAnt: prev?.spendFmt || m.semAnt }
          if (n.includes('lead') || n.includes('venda')) return { ...m, resultado: cur.resultadoFmt, semAnt: prev?.resultadoFmt || m.semAnt }
          if (n.includes('cpl') || n.includes('cpa') || n.includes('roas')) return { ...m, resultado: cur.cplFmt, semAnt: prev?.cplFmt || m.semAnt }
          if (n.includes('alcan')) return { ...m, resultado: cur.reachFmt, semAnt: prev?.reachFmt || m.semAnt }
          return m
        }),
      }))
      setShowImport(false)
    } catch (e: unknown) {
      setImportMsg('❌ ' + (e instanceof Error ? e.message : 'Erro'))
    }
    setImporting(false)
  }

  function calcAll() {
    update(prev => ({
      ...prev,
      metricas: prev.metricas.map(m => {
        if (!m.resultado || !m.semAnt) return m
        const cur = parseFloat(m.resultado.replace(/[^\d.,]/g, '').replace(',', '.'))
        const ant = parseFloat(m.semAnt.replace(/[^\d.,]/g, '').replace(',', '.'))
        if (!ant || isNaN(cur) || isNaN(ant)) return m
        const diff = ((cur - ant) / ant * 100).toFixed(1)
        return { ...m, vsPercent: (cur > ant ? '+' : '') + diff + '%' }
      }),
    }))
  }

  if (view === 'preview') return <Preview D={D} onBack={() => setView('form')} />

  return (
    <div className={styles.page}>
      {/* TOPBAR */}
      <div className={`${styles.topbar} no-print`}>
        <div className={styles.topbarLeft}>
          <span className={styles.ngpBadge}>NGP</span>
          <span className={styles.topbarSub}>Relatório Semanal</span>
        </div>
        <div className={styles.topbarRight}>
          <span className={styles.savedTag} style={{ opacity: saved ? 1 : 0 }}>✓ salvo</span>
          {isNgp && D.clienteUsername && (
            <button className={styles.btnMeta} onClick={() => setShowImport(true)}>📥 Meta</button>
          )}
          <button className={styles.btn} onClick={saveToCloud}>☁ Salvar na nuvem</button>
          <button className={styles.btn} onClick={() => setView('preview')}>Prévia</button>
          <button className={`${styles.btn} ${styles.btnRed}`} onClick={() => window.print()}>⬇ Gerar PDF</button>
        </div>
      </div>

      {/* IMPORT MODAL */}
      {showImport && (
        <div className={styles.modalOverlay} onClick={e => { if (e.target === e.currentTarget) setShowImport(false) }}>
          <div className={styles.modalBox}>
            <div className={styles.modalTitle}>📥 Importar métricas do Meta</div>
            <div className={styles.modalSub}>Os resultados serão preenchidos automaticamente no relatório.</div>
            <label className={styles.impLbl}>Período atual</label>
            <select className={styles.impSelect} value={importPeriod} onChange={e => setImportPeriod(e.target.value)}>
              <option value="last_7d">Últimos 7 dias</option>
              <option value="last_14d">Últimos 14 dias</option>
              <option value="last_30d">Últimos 30 dias</option>
              <option value="this_month">Este mês</option>
              <option value="last_month">Mês anterior</option>
              <option value="custom">Personalizado</option>
            </select>
            {importPeriod === 'custom' && (
              <div className={styles.impRow}>
                <input type="date" className={styles.impDate} value={importSince} onChange={e => setImportSince(e.target.value)} />
                <input type="date" className={styles.impDate} value={importUntil} onChange={e => setImportUntil(e.target.value)} />
              </div>
            )}
            {importMsg && <div className={styles.impMsg}>{importMsg}</div>}
            <div className={styles.impActions}>
              <button className={styles.btn} onClick={() => setShowImport(false)}>Cancelar</button>
              <button className={styles.btnMeta} onClick={doImport} disabled={importing}>{importing ? 'Buscando...' : 'Importar'}</button>
            </div>
          </div>
        </div>
      )}

      <div className={styles.formWrap}>
        {/* 00 — CABEÇALHO */}
        <Section>
          <div className={styles.fieldRow}>
            <Field label="Cliente">
              {isNgp ? (
                <select className={styles.input} value={D.clienteUsername}
                  onChange={e => {
                    const c = ngpClientes.find(x => x.username === e.target.value)
                    update(p => ({ ...p, clienteUsername: e.target.value, cliente: c?.nome || '' }))
                  }}>
                  <option value="">Selecionar cliente</option>
                  {ngpClientes.map(c => <option key={c.username} value={c.username}>{c.nome}</option>)}
                </select>
              ) : (
                <input className={styles.input} value={D.cliente} onChange={e => update(p => ({ ...p, cliente: e.target.value }))} placeholder="Nome do cliente" />
              )}
            </Field>
            <Field label="Gestor">
              <input className={styles.input} value={D.gestor} onChange={e => update(p => ({ ...p, gestor: e.target.value }))} placeholder="Seu nome" />
            </Field>
            <Field label="Período">
              <input className={styles.input} value={D.periodo} onChange={e => update(p => ({ ...p, periodo: e.target.value }))} placeholder="DD/MM a DD/MM" />
            </Field>
          </div>
        </Section>

        {/* 01 — RESUMO */}
        <Section num="01" title="Resumo da Semana">
          <textarea className={styles.textarea} rows={4} value={D.resumo} onChange={e => update(p => ({ ...p, resumo: e.target.value }))} placeholder="Escreva aqui o resumo semanal..." />
        </Section>

        {/* 02 — NÚMEROS */}
        <Section num="02" title="Números da Semana">
          <table className={styles.metTable}>
            <thead>
              <tr>
                <th>MÉTRICA</th>
                {D.showMeta && <th>META</th>}
                <th>RESULTADO</th>
                <th>SEMANA ANTERIOR</th>
                <th>VARIAÇÃO</th>
                <th>COR</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {D.metricas.map((m, i) => (
                <tr key={m.id}>
                  <td><input className={styles.cellInput} value={m.nome} onChange={e => update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, nome: e.target.value } : x) }))} /></td>
                  {D.showMeta && <td><input className={styles.cellInput} value={m.meta} placeholder="Meta" onChange={e => update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, meta: e.target.value } : x) }))} /></td>}
                  <td><input className={styles.cellInput} value={m.resultado} placeholder="Resultado" onChange={e => update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, resultado: e.target.value } : x) }))} /></td>
                  <td><input className={styles.cellInput} value={m.semAnt} placeholder="Valor anterior" onChange={e => update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, semAnt: e.target.value } : x) }))} /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <input className={styles.cellInput} value={m.vsPercent} placeholder="%" onChange={e => update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, vsPercent: e.target.value } : x) }))} style={{ width: 70 }} />
                      <button className={styles.calcBtn} onClick={() => {
                        const cur = parseFloat(m.resultado.replace(/[^\d.,]/g, '').replace(',', '.'))
                        const ant = parseFloat(m.semAnt.replace(/[^\d.,]/g, '').replace(',', '.'))
                        if (ant && !isNaN(cur)) {
                          const diff = ((cur - ant) / ant * 100).toFixed(1)
                          update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, vsPercent: (cur > ant ? '+' : '') + diff + '%' } : x) }))
                        }
                      }}>Calc</button>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: 4 }}>
                      {['green', 'red', 'gray'].map(c => (
                        <button key={c} className={`${styles.colorDot} ${m.cor === c ? styles.colorSelected : ''}`}
                          style={{ background: c === 'green' ? '#16a34a' : c === 'red' ? '#dc2626' : '#d1d5db' }}
                          onClick={() => update(p => ({ ...p, metricas: p.metricas.map((x, j) => j === i ? { ...x, cor: m.cor === c ? '' : c } : x) }))} />
                      ))}
                    </div>
                  </td>
                  <td><button className={styles.removeBtn} onClick={() => update(p => ({ ...p, metricas: p.metricas.filter((_, j) => j !== i) }))}>×</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button className={styles.btnAdd} onClick={() => update(p => ({ ...p, metricas: [...p.metricas, { id: uid(), nome: '', meta: '', resultado: '', semAnt: '', vsPercent: '', cor: '' }] }))}>+ Linha</button>
            <button className={styles.btnAdd} onClick={calcAll}>↺ Calcular tudo</button>
            <button className={styles.btnAdd} onClick={() => update(p => ({ ...p, showMeta: !p.showMeta }))}>{D.showMeta ? '− Meta' : '+ Meta'}</button>
          </div>
        </Section>

        {/* 03 — CRIATIVOS */}
        <Section num="03" title="Criativos Vencedores">
          {D.criativos.map((c, i) => (
            <div key={c.id} className={styles.criativoCard}>
              <div className={styles.criativoHeader}>
                <input className={styles.input} value={c.nome} placeholder={`Criativo ${i + 1}`} onChange={e => update(p => ({ ...p, criativos: p.criativos.map((x, j) => j === i ? { ...x, nome: e.target.value } : x) }))} />
                <button className={styles.removeBtn} onClick={() => update(p => ({ ...p, criativos: p.criativos.filter((_, j) => j !== i) }))}>×</button>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', margin: '8px 0' }}>
                {c.chips.map((ch, ci) => (
                  <div key={ch.id} style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                    <input className={styles.chipLabel} value={ch.label} onChange={e => update(p => ({ ...p, criativos: p.criativos.map((x, j) => j === i ? { ...x, chips: x.chips.map((cx, cj) => cj === ci ? { ...cx, label: e.target.value } : cx) } : x) }))} />
                    <input className={styles.chipVal} value={ch.val} placeholder="valor" onChange={e => update(p => ({ ...p, criativos: p.criativos.map((x, j) => j === i ? { ...x, chips: x.chips.map((cx, cj) => cj === ci ? { ...cx, val: e.target.value } : cx) } : x) }))} />
                  </div>
                ))}
              </div>
              <textarea className={styles.textarea} rows={2} value={c.porqueGanha} placeholder="Por que está ganhando?" onChange={e => update(p => ({ ...p, criativos: p.criativos.map((x, j) => j === i ? { ...x, porqueGanha: e.target.value } : x) }))} />
            </div>
          ))}
          <button className={styles.btnAdd} onClick={() => update(p => ({ ...p, criativos: [...p.criativos, defaultCriativo()] }))}>+ Criativo</button>
        </Section>

        {/* 04 — AÇÕES */}
        <Section num="04" title="Ações da Semana">
          {D.acoes.map((a, i) => (
            <div key={i} className={styles.acaoRow}>
              <input className={styles.input} value={a.acao} placeholder={`Ação ${i + 1}`} style={{ flex: 1 }} onChange={e => update(p => ({ ...p, acoes: p.acoes.map((x, j) => j === i ? { ...x, acao: e.target.value } : x) }))} />
              <input className={styles.input} value={a.motivo} placeholder="Motivo" style={{ flex: 1 }} onChange={e => update(p => ({ ...p, acoes: p.acoes.map((x, j) => j === i ? { ...x, motivo: e.target.value } : x) }))} />
              <button className={styles.removeBtn} onClick={() => update(p => ({ ...p, acoes: p.acoes.filter((_, j) => j !== i) }))}>×</button>
            </div>
          ))}
          <button className={styles.btnAdd} onClick={() => update(p => ({ ...p, acoes: [...p.acoes, { acao: '', motivo: '' }] }))}>+ Ação</button>
        </Section>

        {/* 05 — PRÓXIMOS PASSOS */}
        <Section num="05" title="Próximos Passos">
          {D.passos.map((p2, i) => (
            <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <input className={styles.input} value={p2} placeholder={`Passo ${i + 1}`} style={{ flex: 1 }} onChange={e => update(p => ({ ...p, passos: p.passos.map((x, j) => j === i ? e.target.value : x) }))} />
              <button className={styles.removeBtn} onClick={() => update(p => ({ ...p, passos: p.passos.filter((_, j) => j !== i) }))}>×</button>
            </div>
          ))}
          <button className={styles.btnAdd} onClick={() => update(p => ({ ...p, passos: [...p.passos, ''] }))}>+ Passo</button>
        </Section>
      </div>
    </div>
  )
}

// ── Suspense obrigatório para useSearchParams no Next.js 13+ ──────────────────
export default function RelatorioPage() {
  return (
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }} />}>
      <RelatorioContent />
    </Suspense>
  )
}

function Section({ num, title, children }: { num?: string; title?: string; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #e5e5ea', borderRadius: 12, padding: 24, marginBottom: 20 }}>
      {(num || title) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
          {num && <div style={{ width: 28, height: 28, background: '#cc1414', borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 800, fontSize: 12, flexShrink: 0 }}>{num}</div>}
          {title && <div style={{ fontSize: 16, fontWeight: 700, color: '#111' }}>{title}</div>}
        </div>
      )}
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: 1 }}>
      <label style={{ fontSize: 10, fontWeight: 600, color: '#aeaeb2', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{label}</label>
      {children}
    </div>
  )
}

function Preview({ D, onBack }: { D: ReportData; onBack: () => void }) {
  return (
    <div style={{ maxWidth: 900, margin: '0 auto', padding: 24, fontFamily: "'Sora', sans-serif" }}>
      <div className="no-print" style={{ display: 'flex', gap: 10, marginBottom: 24 }}>
        <button onClick={onBack} style={{ padding: '8px 16px', background: '#fff', border: '1.5px solid #e5e5ea', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' }}>← Editar</button>
        <button onClick={() => window.print()} style={{ padding: '8px 16px', background: '#cc1414', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 700, fontFamily: 'inherit' }}>⬇ Gerar PDF</button>
      </div>
      <div style={{ background: '#0d0d0d', color: '#fff', borderRadius: 12, padding: '20px 28px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <div><div style={{ fontSize: 20, fontWeight: 800 }}>NGP <span style={{ color: '#cc1414' }}>Dashboard</span></div><div style={{ fontSize: 12, color: '#666' }}>Relatório Semanal</div></div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontWeight: 700, fontSize: 15 }}>{D.cliente || 'Cliente'}</div>
          <div style={{ fontSize: 12, color: '#666' }}>{D.periodo}</div>
          <div style={{ fontSize: 12, color: '#666' }}>Gestor: {D.gestor}</div>
        </div>
      </div>
      {D.resumo && <div style={{ background: '#fff', border: '1px solid #e5e5ea', borderRadius: 12, padding: 24, marginBottom: 16 }}><div style={{ fontWeight: 700, marginBottom: 8 }}>01 Resumo da Semana</div><p style={{ fontSize: 13, color: '#444', lineHeight: 1.7 }}>{D.resumo}</p></div>}
      <div style={{ background: '#fff', border: '1px solid #e5e5ea', borderRadius: 12, padding: 24, marginBottom: 16, overflowX: 'auto' }}>
        <div style={{ fontWeight: 700, marginBottom: 12 }}>02 Números da Semana</div>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
          <thead><tr style={{ background: '#f5f5f7' }}>{['MÉTRICA', D.showMeta ? 'META' : null, 'RESULTADO', 'ANT.', 'VAR.'].filter(Boolean).map(h => <th key={h!} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 600, fontSize: 10, color: '#aeaeb2', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{h}</th>)}</tr></thead>
          <tbody>{D.metricas.map(m => <tr key={m.id} style={{ borderBottom: '1px solid #f0f0f2' }}>
            <td style={{ padding: '10px 12px', fontWeight: 600 }}>{m.nome}</td>
            {D.showMeta && <td style={{ padding: '10px 12px', color: '#6e6e73' }}>{m.meta || '—'}</td>}
            <td style={{ padding: '10px 12px', fontWeight: 700, color: '#111' }}>{m.resultado || '—'}</td>
            <td style={{ padding: '10px 12px', color: '#6e6e73' }}>{m.semAnt || '—'}</td>
            <td style={{ padding: '10px 12px', fontWeight: 700, color: m.cor === 'green' ? '#16a34a' : m.cor === 'red' ? '#dc2626' : '#6e6e73' }}>{m.vsPercent || '—'}</td>
          </tr>)}</tbody>
        </table>
      </div>
    </div>
  )
}
