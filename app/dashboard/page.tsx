'use client'
import { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { getSession } from '@/lib/auth'
import { metaCall } from '@/lib/meta'
import { parseIns, fmt, fmtN, fmtI } from '@/lib/utils'
import { SURL, ANON, BG_COLORS } from '@/lib/constants'
import { Campaign, Cliente, DateParam } from '@/types'
import Sidebar from '@/components/Sidebar'
import PeriodFilter from '@/components/PeriodFilter'
import styles from './dashboard.module.css'

type RawCamp = { id: string; name: string; status: string; objective: string }

export default function DashboardPage() {
  const router = useRouter()
  const sess = getSession()
  const [allClients, setAllClients] = useState<Cliente[]>([])
  const [viewing, setViewing] = useState<{ id: string; name: string } | null>(null)
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [campsCmp, setCampsCmp] = useState<Campaign[]>([])
  const [activeTab, setActiveTab] = useState<'resumo' | 'campanhas' | 'graficos'>('resumo')
  const [loading, setLoading] = useState(false)
  const [loadingMsg, setLoadingMsg] = useState('')
  const [search, setSearch] = useState('')
  const [dateParam, setDateParam] = useState<DateParam>({ date_preset: 'last_30d' })
  const [periodLabel, setPeriodLabel] = useState('Últimos 30 dias')
  const [cmpLabel, setCmpLabel] = useState('')
  const [showAddModal, setShowAddModal] = useState(false)
  const [addForm, setAddForm] = useState({ nome: '', username: '', meta_account_id: '', senha: '' })
  const [addLoading, setAddLoading] = useState(false)
  const [addError, setAddError] = useState('')

  useEffect(() => {
    if (!sess || sess.auth !== '1') { router.replace('/login'); return }
    if (sess.role !== 'ngp') { router.replace('/cliente'); return }
    loadClients()
  }, [])

  async function loadClients() {
    try {
      const r = await fetch(`${SURL}/functions/v1/get-ngp-data`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: ANON, Authorization: `Bearer ${ANON}` },
        body: JSON.stringify({ session_token: sess!.session }),
      })
      const d = await r.json()
      if (!r.ok || d.error) throw new Error(d.error || 'Erro ao carregar dados')
      setAllClients(d.clientes || [])
    } catch (e: unknown) {
      console.error(e)
    }
  }

  async function fetchMetrics(rawCamps: RawCamp[], accountId: string, dp: DateParam): Promise<Campaign[]> {
    const results: Campaign[] = []
    for (let i = 0; i < rawCamps.length; i += 10) {
      const batch = rawCamps.slice(i, i + 10)
      await Promise.all(batch.map(async (c) => {
        try {
          const ir = await metaCall(c.id + '/insights', { fields: 'impressions,clicks,spend,ctr,cpc,actions,action_values,purchase_roas', ...dp }, accountId)
          const ins = parseIns(ir.data?.[0] || {})
          results.push({ id: c.id, name: c.name, status: c.status, objective: (c.objective || '').replace(/_/g, ' ').toLowerCase(), ...ins! })
        } catch {
          results.push({ id: c.id, name: c.name, status: c.status, objective: '', spend: 0, impressions: 0, clicks: 0, ctr: 0, cpc: 0, conversations: 0, leads: 0, purchases: 0, purchaseValue: 0, roas: 0, reach: 0 })
        }
      }))
    }
    return results
  }

  const doLoad = useCallback(async (accountId: string, dp: DateParam, cmpDp?: DateParam, cmpLbl?: string) => {
    setLoading(true); setLoadingMsg('Buscando campanhas...')
    setCampsCmp([])
    try {
      const cr = await metaCall('{account_id}/campaigns', { fields: 'id,name,status,objective,daily_budget,lifetime_budget', limit: '100' }, accountId)
      if (cr.error) throw new Error(cr.error.message)
      const rawCamps: RawCamp[] = cr.data || []
      if (!rawCamps.length) throw new Error('Nenhuma campanha encontrada.')

      setLoadingMsg(`Buscando métricas (${rawCamps.length} campanhas)...`)
      const main = await fetchMetrics(rawCamps, accountId, dp)
      setCampaigns(main)

      if (cmpDp) {
        setLoadingMsg('Buscando métricas de comparação...')
        const cmp = await fetchMetrics(rawCamps, accountId, cmpDp)
        setCampsCmp(cmp)
        setCmpLabel(cmpLbl || '')
      } else {
        setCmpLabel('')
      }
    } catch (e: unknown) {
      console.error(e)
    }
    setLoading(false)
  }, [])

  function selectAccount(client: Cliente) {
    if (!client.meta_account_id) { alert(`Cliente "${client.nome}" não tem conta configurada.`); return }
    const accountId = client.meta_account_id
    setViewing({ id: accountId, name: client.nome })
    setCampaigns([])
    setActiveTab('resumo')
    doLoad(accountId, dateParam)
  }

  async function handleAddCliente(e: React.FormEvent) {
    e.preventDefault()
    setAddError('')
    setAddLoading(true)
    try {
      const body: Record<string, string> = {
        nome: addForm.nome.trim(),
        username: addForm.username.trim().toLowerCase(),
        role: 'cliente',
      }
      if (addForm.meta_account_id.trim()) body.meta_account_id = addForm.meta_account_id.trim()
      if (addForm.senha) body.senha = addForm.senha

      const r = await fetch(`${SURL}/rest/v1/usuarios`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: ANON,
          Authorization: `Bearer ${ANON}`,
          Prefer: 'return=minimal',
        },
        body: JSON.stringify(body),
      })
      if (!r.ok) {
        const d = await r.json().catch(() => ({}))
        throw new Error(d.message || d.details || 'Erro ao adicionar cliente')
      }
      setShowAddModal(false)
      setAddForm({ nome: '', username: '', meta_account_id: '', senha: '' })
      await loadClients()
    } catch (e: unknown) {
      setAddError(e instanceof Error ? e.message : 'Erro desconhecido')
    }
    setAddLoading(false)
  }

  function onPeriodApply(main: DateParam, mainLbl: string, cmpDp?: DateParam, cmpLbl?: string) {
    setDateParam(main); setPeriodLabel(mainLbl)
    if (viewing) doLoad(viewing.id, main, cmpDp, cmpLbl)
  }

  const filtered = allClients.filter(c =>
    c.nome.toLowerCase().includes(search.toLowerCase()) ||
    (c.meta_account_id || '').includes(search)
  )

  // Main totals
  const totSpend = campaigns.reduce((s, c) => s + c.spend, 0)
  const totImp = campaigns.reduce((s, c) => s + c.impressions, 0)
  const totClk = campaigns.reduce((s, c) => s + c.clicks, 0)
  const totConv = campaigns.reduce((s, c) => s + c.conversations, 0)
  const totLeads = campaigns.reduce((s, c) => s + c.leads, 0)
  const totPur = campaigns.reduce((s, c) => s + c.purchases, 0)
  const avgCtr = totImp > 0 ? (totClk / totImp * 100) : 0
  const results = totConv || totLeads || totPur
  const resultsLabel = totConv ? 'conv' : totLeads ? 'leads' : 'compras'

  // Comparison totals
  const hasCmp = campsCmp.length > 0
  const cmpSpend = campsCmp.reduce((s, c) => s + c.spend, 0)
  const cmpImp = campsCmp.reduce((s, c) => s + c.impressions, 0)
  const cmpClk = campsCmp.reduce((s, c) => s + c.clicks, 0)
  const cmpConv = campsCmp.reduce((s, c) => s + c.conversations, 0)
  const cmpLeads = campsCmp.reduce((s, c) => s + c.leads, 0)
  const cmpPur = campsCmp.reduce((s, c) => s + c.purchases, 0)
  const cmpResults = cmpConv || cmpLeads || cmpPur
  const cmpAvgCtr = cmpImp > 0 ? (cmpClk / cmpImp * 100) : 0

  function delta(cur: number, prev: number) {
    if (!prev) return undefined
    return ((cur - prev) / prev) * 100
  }

  if (!sess) return null

  return (
    <div className={styles.layout}>
      {showAddModal && (
        <div className={styles.modalOverlay} onClick={() => setShowAddModal(false)}>
          <div className={styles.modal} onClick={e => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2 className={styles.modalTitle}>Adicionar conta</h2>
              <button className={styles.modalClose} onClick={() => setShowAddModal(false)}>✕</button>
            </div>
            <form onSubmit={handleAddCliente} className={styles.modalForm}>
              <label className={styles.formLabel}>Nome do cliente *</label>
              <input className={styles.formInput} type="text" placeholder="Ex: Empresa XYZ" value={addForm.nome} onChange={e => setAddForm(f => ({ ...f, nome: e.target.value }))} required />

              <label className={styles.formLabel}>Username (login) *</label>
              <input className={styles.formInput} type="text" placeholder="Ex: empresa_xyz" value={addForm.username} onChange={e => setAddForm(f => ({ ...f, username: e.target.value }))} required />

              <label className={styles.formLabel}>ID da conta Meta Ads</label>
              <input className={styles.formInput} type="text" placeholder="Ex: act_123456789" value={addForm.meta_account_id} onChange={e => setAddForm(f => ({ ...f, meta_account_id: e.target.value }))} />

              <label className={styles.formLabel}>Senha</label>
              <input className={styles.formInput} type="password" placeholder="Senha de acesso do cliente" value={addForm.senha} onChange={e => setAddForm(f => ({ ...f, senha: e.target.value }))} />

              {addError && <p className={styles.formError}>{addError}</p>}

              <div className={styles.modalActions}>
                <button type="button" className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => setShowAddModal(false)}>Cancelar</button>
                <button type="submit" className={`${styles.btn} ${styles.btnPrimary}`} disabled={addLoading}>
                  {addLoading ? 'Salvando...' : 'Adicionar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <Sidebar />
      <div className={styles.main}>
        {/* HEADER */}
        <div className={styles.header}>
          <div className={styles.headerTitle}>
            {viewing ? (
              <div className={styles.viewingBar}>
                <div className={styles.viewingAvatar}>{viewing.name.slice(0,2).toUpperCase()}</div>
                <div>
                  <div className={styles.viewingName}>{viewing.name}</div>
                  <div className={styles.viewingId}>Conta: {viewing.id}</div>
                </div>
                <button className={styles.backBtn} onClick={() => { setViewing(null); setCampaigns([]); setCampsCmp([]) }}>← Trocar conta</button>
              </div>
            ) : 'Selecionar conta'}
          </div>
          <div className={styles.headerRight}>
            {viewing && <PeriodFilter onApply={onPeriodApply} />}
            <button className={`${styles.btn} ${styles.btnSecondary}`} onClick={() => { router.push('/relatorio') }}>📄 Relatório ↗</button>
          </div>
        </div>

        {/* CONTENT */}
        <div className={styles.content}>
          {loading && (
            <div className={styles.loadingOverlay}>
              <div className={styles.spinner} />
              <p>{loadingMsg}</p>
            </div>
          )}

          {!viewing ? (
            /* ACCOUNT SELECTOR */
            <div className={styles.selectScreen}>
              <div className={styles.selHeader}>
                <div className={styles.selHeaderRow}>
                  <div>
                    <h1 className={styles.selTitle}>Selecionar conta</h1>
                    <p className={styles.selSub}>Escolha o cliente para visualizar os dados</p>
                  </div>
                  <button className={`${styles.btn} ${styles.btnPrimary}`} onClick={() => { setShowAddModal(true); setAddError('') }}>+ Adicionar conta</button>
                </div>
                <input className={styles.searchInput} type="text" placeholder="🔍 Buscar cliente..." value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              <div className={styles.accGrid}>
                {filtered.map((c, i) => {
                  const initials = c.nome.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
                  const bg = BG_COLORS[i % BG_COLORS.length]
                  return (
                    <div key={c.username} className={styles.accCard} onClick={() => selectAccount(c)}>
                      <div className={styles.accAvatar} style={{ background: `linear-gradient(${bg})` }}>{initials}</div>
                      <div className={styles.accName}>{c.nome}</div>
                      <div className={styles.accId}>{c.meta_account_id || '—'}</div>
                      <div className={`${styles.accBadge} ${c.meta_account_id ? styles.ok : styles.err}`}>
                        {c.meta_account_id ? '✓ Conta configurada' : '⚠️ Sem conta'}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          ) : (
            /* DASHBOARD */
            <div>
              {hasCmp && (
                <div className={styles.cmpBanner}>
                  <span className={styles.cmpBannerLabel}>Comparando:</span>
                  <span className={styles.cmpBannerPeriod}>{periodLabel}</span>
                  <span className={styles.cmpBannerVs}>vs.</span>
                  <span className={styles.cmpBannerPeriod}>{cmpLabel}</span>
                </div>
              )}

              {/* TABS */}
              <div className={styles.tabs}>
                {(['resumo', 'campanhas', 'graficos'] as const).map(t => (
                  <button key={t} className={`${styles.tab} ${activeTab === t ? styles.tabActive : ''}`} onClick={() => setActiveTab(t)}>
                    {t === 'resumo' ? '📊 Resumo' : t === 'campanhas' ? '📋 Campanhas' : '📈 Gráficos'}
                  </button>
                ))}
              </div>

              {/* RESUMO */}
              {activeTab === 'resumo' && (
                <div>
                  <div className={styles.kpiGrid}>
                    <KPICard
                      label="Investido" value={`R$ ${fmt(totSpend)}`} sub="Total gasto em anúncios"
                      cmpValue={hasCmp ? `R$ ${fmt(cmpSpend)}` : undefined}
                      delta={hasCmp ? delta(totSpend, cmpSpend) : undefined}
                    />
                    <KPICard
                      label="Resultados" value={`${fmtN(results)} ${resultsLabel}`} sub="Conversas, leads ou compras"
                      cmpValue={hasCmp ? fmtN(cmpResults) : undefined}
                      delta={hasCmp ? delta(results, cmpResults) : undefined}
                    />
                    <KPICard
                      label="Impressões" value={fmtI(totImp)} sub="Vezes exibido"
                      cmpValue={hasCmp ? fmtI(cmpImp) : undefined}
                      delta={hasCmp ? delta(totImp, cmpImp) : undefined}
                    />
                    <KPICard
                      label="CTR Médio" value={`${avgCtr.toFixed(2)}%`} sub="% cliques por impressão"
                      cmpValue={hasCmp ? `${cmpAvgCtr.toFixed(2)}%` : undefined}
                      delta={hasCmp ? delta(avgCtr, cmpAvgCtr) : undefined}
                    />
                    <KPICard
                      label="Cliques" value={fmtN(totClk)} sub="Total de cliques"
                      cmpValue={hasCmp ? fmtN(cmpClk) : undefined}
                      delta={hasCmp ? delta(totClk, cmpClk) : undefined}
                    />
                    <KPICard
                      label="CPC Médio" value={`R$ ${fmt(totClk > 0 ? totSpend / totClk : 0)}`} sub="Custo por clique"
                      cmpValue={hasCmp ? `R$ ${fmt(cmpClk > 0 ? cmpSpend / cmpClk : 0)}` : undefined}
                      delta={hasCmp ? delta(totClk > 0 ? totSpend / totClk : 0, cmpClk > 0 ? cmpSpend / cmpClk : 0) : undefined}
                      invertDelta
                    />
                  </div>
                </div>
              )}

              {/* CAMPANHAS */}
              {activeTab === 'campanhas' && (
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <thead>
                      <tr>
                        <th>Campanha</th><th>Status</th><th>Investido</th>
                        <th>Impressões</th><th>Cliques</th><th>CTR</th>
                        <th>Conv/Leads</th><th>ROAS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {campaigns.length === 0 ? (
                        <tr><td colSpan={8} style={{ textAlign: 'center', padding: '32px', color: 'var(--text3)' }}>Nenhuma campanha</td></tr>
                      ) : campaigns.map(c => (
                        <tr key={c.id}>
                          <td><div className={styles.campName}>{c.name}</div><div className={styles.campObj}>{c.objective}</div></td>
                          <td><span className={`${styles.pill} ${c.status === 'ACTIVE' ? styles.active : styles.paused}`}>{c.status === 'ACTIVE' ? 'Ativa' : 'Pausada'}</span></td>
                          <td>R$ {fmt(c.spend)}</td>
                          <td>{fmtI(c.impressions)}</td>
                          <td>{fmtN(c.clicks)}</td>
                          <td>{c.ctr.toFixed(2)}%</td>
                          <td>{fmtN(c.conversations || c.leads || c.purchases)}</td>
                          <td>{c.roas > 0 ? c.roas.toFixed(2) + 'x' : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* GRÁFICOS */}
              {activeTab === 'graficos' && (
                <div className={styles.chartsGrid}>
                  <ChartCard campaigns={campaigns} metric="spend" label="Investimento por Campanha" />
                  <ChartCard campaigns={campaigns} metric="impressions" label="Impressões por Campanha" />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function KPICard({ label, value, sub, cmpValue, delta, invertDelta }: {
  label: string; value: string; sub: string
  cmpValue?: string; delta?: number; invertDelta?: boolean
}) {
  const isPos = delta !== undefined ? (invertDelta ? delta < 0 : delta > 0) : false
  return (
    <div className={styles.kpiCard}>
      <div className={styles.kpiLabel}>{label}</div>
      <div className={styles.kpiValueRow}>
        <div className={styles.kpiValue}>{value}</div>
        {delta !== undefined && (
          <span className={`${styles.kpiDeltaBadge} ${isPos ? styles.deltaPos : styles.deltaNeg}`}>
            {delta > 0 ? '▲' : '▼'} {Math.abs(delta).toFixed(1)}%
          </span>
        )}
      </div>
      {cmpValue !== undefined ? (
        <div className={styles.kpiCmp}>{cmpValue} no período anterior</div>
      ) : (
        <div className={styles.kpiSub}>{sub}</div>
      )}
    </div>
  )
}

function ChartCard({ campaigns, metric, label }: { campaigns: Campaign[]; metric: keyof Campaign; label: string }) {
  if (typeof window === 'undefined') return null
  const top = [...campaigns].sort((a, b) => Number(b[metric]) - Number(a[metric])).slice(0, 8)
  return (
    <div className={styles.chartCard}>
      <div className={styles.chartTitle}>{label}</div>
      <div style={{ overflowX: 'auto' }}>
        {top.map(c => (
          <div key={c.id} className={styles.chartBar}>
            <div className={styles.chartBarLabel}>{c.name.slice(0, 30)}</div>
            <div className={styles.chartBarTrack}>
              <div className={styles.chartBarFill} style={{ width: `${Math.min(100, (Number(c[metric]) / Number(top[0][metric])) * 100)}%` }} />
            </div>
            <div className={styles.chartBarVal}>{metric === 'spend' ? `R$ ${fmt(c.spend)}` : fmtI(Number(c[metric]))}</div>
          </div>
        ))}
      </div>
    </div>
  )
}
