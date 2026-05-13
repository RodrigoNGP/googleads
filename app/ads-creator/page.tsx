'use client';

import { useState } from 'react';
import './ads-creator.css';

// ── Types ──────────────────────────────────────────────────────────────────

interface Keyword {
  termo: string;
  tipo: 'Exata' | 'Frase' | 'Ampla';
  intencao: string;
  volumeEstimado: string;
  competicao: string;
  cpcEstimado: string;
}

interface Titulo {
  texto: string;
  chars: number;
  destaque: string;
}

interface Descricao {
  texto: string;
  chars: number;
  destaque: string;
}

interface QualityFator {
  fator: string;
  status: string;
  dica: string;
}

interface ChecklistItem {
  item: string;
  feito: boolean;
  impacto: string;
}

interface CampaignResult {
  palavrasChave: Keyword[];
  palavrasNegativas: string[];
  titulos: Titulo[];
  descricoes: Descricao[];
  qualityScore: {
    estimativa: number;
    classificacao: string;
    fatores: QualityFator[];
    checklist: ChecklistItem[];
  };
  estrutura: {
    nomeGrupoanuncio: string;
    estrategiaLances: string;
    extensoes: string[];
    dicasPrincipais: string[];
  };
}

// ── Helpers ────────────────────────────────────────────────────────────────

function getBadgeClass(tipo: string) {
  const map: Record<string, string> = {
    Exata: 'badgeExata',
    Frase: 'badgeFrase',
    Ampla: 'badgeAmpla',
    Compra: 'badgeCompra',
    Pesquisa: 'badgePesquisa',
    'Informação': 'badgeInformação',
    'Navegação': 'badgeNavegação',
    Alto: 'badgeAlto',
    'Médio': 'badgeMédio',
    Baixo: 'badgeBaixo',
  };
  return map[tipo] ?? 'badgeMédio';
}

function getStatusClass(s: string) {
  if (s === 'Alta') return 'statusAlta';
  if (s === 'Média') return 'statusMédia';
  return 'statusBaixa';
}

function getImpactClass(i: string) {
  if (i === 'Alto') return 'impactAlto';
  if (i === 'Médio') return 'impactMédio';
  return 'impactBaixo';
}

function getCharClass(chars: number, max: number) {
  const pct = chars / max;
  if (pct > 1) return 'over';
  if (pct > 0.9) return 'warn';
  return 'ok';
}

function CopyIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
    </svg>
  );
}

function CheckIcon({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}

// ── Copy Button ────────────────────────────────────────────────────────────

function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button className={`copyBtn${copied ? ' copied' : ''}`} onClick={handleCopy}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? 'Copiado!' : label}
    </button>
  );
}

// ── Ad Preview ─────────────────────────────────────────────────────────────

function AdPreview({ titulos, descricoes, url }: { titulos: Titulo[]; descricoes: Descricao[]; url: string }) {
  const [titleIdx, setTitleIdx] = useState(0);
  const [descIdx, setDescIdx] = useState(0);

  const t1 = titulos[titleIdx]?.texto ?? '';
  const t2 = titulos[(titleIdx + 1) % titulos.length]?.texto ?? '';
  const t3 = titulos[(titleIdx + 2) % titulos.length]?.texto ?? '';
  const desc = descricoes[descIdx]?.texto ?? '';

  const displayUrl = url ? url.replace(/^https?:\/\//, '').split('/')[0] : 'seusite.com.br';

  return (
    <div className="adPreview">
      <div className="adPreviewLabel">Prévia do Anúncio Google</div>
      <div className="adPreviewUrl">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#1D4ED8" strokeWidth="2">
          <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
        </svg>
        {displayUrl}
      </div>
      <div className="adPreviewTitle">
        {t1} | {t2} | {t3}
      </div>
      <div className="adPreviewDesc">{desc}</div>
      <div style={{ marginTop: 10, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button
          className="copyBtn"
          onClick={() => setTitleIdx((i) => (i + 3) % titulos.length)}
          style={{ fontSize: 11 }}
        >
          Próximos Títulos
        </button>
        <button
          className="copyBtn"
          onClick={() => setDescIdx((i) => (i + 1) % descricoes.length)}
          style={{ fontSize: 11 }}
        >
          Próxima Descrição
        </button>
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────

type Tab = 'keywords' | 'anuncio' | 'qualidade' | 'estrutura';

export default function AdsCreatorPage() {
  const [form, setForm] = useState({
    produto: '',
    descricao: '',
    url: '',
    publico: '',
    localizacao: '',
    objetivo: 'Vendas',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<CampaignResult | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('keywords');
  const [filterTipo, setFilterTipo] = useState<string>('Todos');
  const [filterIntencao, setFilterIntencao] = useState<string>('Todos');

  const update = (k: string, v: string) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setLoading(true);
    setActiveTab('keywords');

    try {
      const res = await fetch('/api/ads-creator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro desconhecido');
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar campanha.');
    } finally {
      setLoading(false);
    }
  };

  const filteredKw = result?.palavrasChave.filter((kw) => {
    if (filterTipo !== 'Todos' && kw.tipo !== filterTipo) return false;
    if (filterIntencao !== 'Todos' && kw.intencao !== filterIntencao) return false;
    return true;
  });

  const allKeywordsText = result?.palavrasChave.map((k) => `[${k.tipo}] ${k.termo}`).join('\n') ?? '';
  const allTitulosText = result?.titulos.map((t) => t.texto).join('\n') ?? '';
  const allDescsText = result?.descricoes.map((d) => d.texto).join('\n') ?? '';

  return (
    <div className="page">
      {/* Header */}
      <header className="header">
        <button className="backBtn" onClick={() => window.history.back()}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
          Voltar
        </button>
        <div className="headerDivider" />
        <div className="headerTitle">
          🎯 Criador de Campanha
          <span className="googleBadge">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="11" cy="11" r="8" /><path d="M21 21l-4.35-4.35" />
            </svg>
            Google Ads
          </span>
        </div>
      </header>

      {/* Layout */}
      <div className="layout">
        {/* ── Form ── */}
        <aside>
          <div className="formCard">
            <div className="formCardHeader">
              <div className="formCardTitle">Dados da Campanha</div>
              <div className="formCardSub">Preencha para gerar sua campanha com IA</div>
            </div>
            <form className="formBody" onSubmit={handleSubmit}>
              <div className="fieldGroup">
                <label className="label">
                  Produto / Serviço <span className="required">*</span>
                </label>
                <input
                  className="input"
                  placeholder="Ex: Curso de Marketing Digital"
                  value={form.produto}
                  onChange={(e) => update('produto', e.target.value)}
                  required
                />
              </div>

              <div className="fieldGroup">
                <label className="label">
                  O que você vende <span className="required">*</span>
                </label>
                <textarea
                  className="textarea"
                  placeholder="Descreva seu produto, diferenciais, proposta de valor..."
                  value={form.descricao}
                  onChange={(e) => update('descricao', e.target.value)}
                  required
                />
              </div>

              <div className="fieldGroup">
                <label className="label">
                  URL da Landing Page <span className="optionalTag">opcional</span>
                </label>
                <input
                  className="input"
                  placeholder="https://seusite.com.br/produto"
                  value={form.url}
                  onChange={(e) => update('url', e.target.value)}
                  type="url"
                />
              </div>

              <div className="fieldGroup">
                <label className="label">
                  Público-alvo <span className="required">*</span>
                </label>
                <textarea
                  className="textarea"
                  style={{ minHeight: 64 }}
                  placeholder="Ex: Empreendedores 30-50 anos que querem aumentar vendas online"
                  value={form.publico}
                  onChange={(e) => update('publico', e.target.value)}
                  required
                />
              </div>

              <div className="fieldGroup">
                <label className="label">
                  Localização <span className="optionalTag">opcional</span>
                </label>
                <input
                  className="input"
                  placeholder="Ex: São Paulo, Brasil"
                  value={form.localizacao}
                  onChange={(e) => update('localizacao', e.target.value)}
                />
              </div>

              <div className="fieldGroup">
                <label className="label">
                  Objetivo da Campanha <span className="required">*</span>
                </label>
                <select
                  className="select"
                  value={form.objetivo}
                  onChange={(e) => update('objetivo', e.target.value)}
                >
                  <option>Vendas</option>
                  <option>Leads / Cadastros</option>
                  <option>Tráfego para o Site</option>
                  <option>Reconhecimento de Marca</option>
                  <option>Ligações Telefônicas</option>
                  <option>Visitas à Loja</option>
                </select>
              </div>

              <button className="generateBtn" type="submit" disabled={loading}>
                {loading ? (
                  <>
                    <div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                    Gerando com IA...
                  </>
                ) : (
                  <>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                      <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
                    </svg>
                    Gerar Campanha
                  </>
                )}
              </button>
            </form>
          </div>
        </aside>

        {/* ── Results ── */}
        <main className="resultsPanel">
          {/* Error */}
          {error && (
            <div className="errorCard">
              <div className="errorIcon">⚠️</div>
              <div>
                <div className="errorTitle">Erro ao gerar campanha</div>
                <div className="errorText">{error}</div>
              </div>
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="loadingCard">
              <div className="loadingSpinner" />
              <div className="loadingTitle">Analisando e criando sua campanha...</div>
              <div className="loadingSub">O Claude está gerando palavras-chave, títulos, descrições e dicas de Quality Score.</div>
              <div className="loadingSteps">
                {['Pesquisando palavras-chave relevantes', 'Criando títulos otimizados', 'Redigindo descrições persuasivas', 'Calculando Quality Score'].map((s, i) => (
                  <div className="loadingStep" key={i}>
                    <div className="stepDot" style={{ animationDelay: `${i * 0.4}s` }} />
                    {s}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty State */}
          {!loading && !result && !error && (
            <div className="emptyState">
              <div className="emptyIcon">🚀</div>
              <div className="emptyTitle">Pronto para criar sua campanha?</div>
              <div className="emptySub">Preencha o formulário ao lado e a IA vai gerar palavras-chave, títulos, descrições e dicas para você alcançar nota 10.</div>
            </div>
          )}

          {/* Results */}
          {result && !loading && (
            <>
              {/* Quality Score Banner */}
              <div className="scoreCard">
                <div className="scoreLeft">
                  <div className="scoreLabel">Quality Score Estimado</div>
                  <div className="scoreTitle">{result.qualityScore.classificacao}</div>
                  <div className="scoreSub">Siga as recomendações para atingir nota 10/10</div>
                </div>
                <div className="scoreCircle">
                  <div className="scoreNum">{result.qualityScore.estimativa}</div>
                  <div className="scoreMax">/10</div>
                </div>
              </div>

              {/* Tabs */}
              <div className="tabs">
                <div className="tabNav">
                  {([
                    { key: 'keywords', label: 'Palavras-chave', count: result.palavrasChave.length },
                    { key: 'anuncio', label: 'Anúncio', count: result.titulos.length + result.descricoes.length },
                    { key: 'qualidade', label: 'Quality Score', count: result.qualityScore.checklist.length },
                    { key: 'estrutura', label: 'Estrutura', count: null },
                  ] as const).map(({ key, label, count }) => (
                    <button
                      key={key}
                      className={`tabBtn${activeTab === key ? ' active' : ''}`}
                      onClick={() => setActiveTab(key as Tab)}
                    >
                      {label}
                      {count !== null && <span className="tabCount">{count}</span>}
                    </button>
                  ))}
                </div>

                <div className="tabContent">

                  {/* ── Keywords Tab ── */}
                  {activeTab === 'keywords' && (
                    <div>
                      <div className="sectionHeader">
                        <div className="sectionTitle">
                          🔍 Palavras-chave ({filteredKw?.length}/{result.palavrasChave.length})
                        </div>
                        <CopyButton text={allKeywordsText} label="Copiar todas" />
                      </div>

                      {/* Filters */}
                      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                        {['Todos', 'Exata', 'Frase', 'Ampla'].map((t) => (
                          <button
                            key={t}
                            className="copyBtn"
                            style={filterTipo === t ? { background: '#DBEAFE', color: '#1D4ED8', borderColor: '#93C5FD' } : {}}
                            onClick={() => setFilterTipo(t)}
                          >
                            {t}
                          </button>
                        ))}
                        <div style={{ width: 1, background: 'var(--border)', margin: '0 2px' }} />
                        {['Todos', 'Compra', 'Pesquisa', 'Informação', 'Navegação'].map((t) => (
                          <button
                            key={t}
                            className="copyBtn"
                            style={filterIntencao === t ? { background: '#DBEAFE', color: '#1D4ED8', borderColor: '#93C5FD' } : {}}
                            onClick={() => setFilterIntencao(t)}
                          >
                            {t}
                          </button>
                        ))}
                      </div>

                      <div className="kwGrid">
                        {filteredKw?.map((kw, i) => (
                          <div className="kwItem" key={i}>
                            <span className="kwTermo">{kw.termo}</span>
                            <span className={`badge ${getBadgeClass(kw.tipo)}`}>{kw.tipo}</span>
                            <span className={`badge ${getBadgeClass(kw.intencao)}`}>{kw.intencao}</span>
                            <span className="kwCpc">{kw.cpcEstimado}</span>
                          </div>
                        ))}
                      </div>

                      {result.palavrasNegativas.length > 0 && (
                        <>
                          <div className="divider" />
                          <div className="sectionHeader">
                            <div className="sectionTitle">🚫 Palavras Negativas</div>
                            <CopyButton text={result.palavrasNegativas.join('\n')} label="Copiar" />
                          </div>
                          <div className="negativeGrid">
                            {result.palavrasNegativas.map((w, i) => (
                              <span className="negChip" key={i}>✕ {w}</span>
                            ))}
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* ── Anúncio Tab ── */}
                  {activeTab === 'anuncio' && (
                    <div>
                      <AdPreview titulos={result.titulos} descricoes={result.descricoes} url={form.url} />

                      <div className="sectionHeader">
                        <div className="sectionTitle">📝 Títulos <span style={{ color: 'var(--text2)', fontSize: 11 }}>(máx 30 chars)</span></div>
                        <CopyButton text={allTitulosText} label="Copiar todos" />
                      </div>
                      <div className="adItemsGrid" style={{ marginBottom: 20 }}>
                        {result.titulos.map((t, i) => (
                          <div className="adItem" key={i}>
                            <div className="adItemNum">{i + 1}</div>
                            <div className="adItemBody">
                              <div className="adItemText">{t.texto}</div>
                              <div className="adItemMeta">
                                <span className={`charCount ${getCharClass(t.chars, 30)}`}>
                                  {t.texto.length}/30 chars
                                </span>
                                {t.destaque && <span className="adItemDica">{t.destaque}</span>}
                              </div>
                            </div>
                            <button className="adItemCopy" onClick={() => navigator.clipboard.writeText(t.texto)}>
                              <CopyIcon />
                            </button>
                          </div>
                        ))}
                      </div>

                      <div className="sectionHeader">
                        <div className="sectionTitle">💬 Descrições <span style={{ color: 'var(--text2)', fontSize: 11 }}>(máx 90 chars)</span></div>
                        <CopyButton text={allDescsText} label="Copiar todas" />
                      </div>
                      <div className="adItemsGrid">
                        {result.descricoes.map((d, i) => (
                          <div className="adItem" key={i}>
                            <div className="adItemNum">{i + 1}</div>
                            <div className="adItemBody">
                              <div className="adItemText">{d.texto}</div>
                              <div className="adItemMeta">
                                <span className={`charCount ${getCharClass(d.chars, 90)}`}>
                                  {d.texto.length}/90 chars
                                </span>
                                {d.destaque && <span className="adItemDica">{d.destaque}</span>}
                              </div>
                            </div>
                            <button className="adItemCopy" onClick={() => navigator.clipboard.writeText(d.texto)}>
                              <CopyIcon />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── Quality Score Tab ── */}
                  {activeTab === 'qualidade' && (
                    <div>
                      <div className="sectionTitle" style={{ marginBottom: 12 }}>📊 Fatores de Quality Score</div>
                      <div className="factorsGrid">
                        {result.qualityScore.fatores.map((f, i) => (
                          <div className="factorItem" key={i}>
                            <div className="factorTop">
                              <div className="factorName">{f.fator}</div>
                              <span className={`statusBadge ${getStatusClass(f.status)}`}>{f.status}</span>
                            </div>
                            <div className="factorDica">💡 {f.dica}</div>
                          </div>
                        ))}
                      </div>

                      <div className="divider" />

                      <div className="sectionTitle" style={{ marginBottom: 12 }}>✅ Checklist de Otimização</div>
                      <div className="checklistGrid">
                        {result.qualityScore.checklist.map((c, i) => (
                          <div className="checkItem" key={i}>
                            <div className={`checkIcon ${c.feito ? 'checkDone' : 'checkTodo'}`}>
                              {c.feito ? <CheckIcon /> : '—'}
                            </div>
                            <span className="checkLabel" style={{ textDecoration: c.feito ? 'none' : 'none', color: c.feito ? 'var(--text)' : 'var(--text2)' }}>
                              {c.item}
                            </span>
                            <span className={`checkImpact ${getImpactClass(c.impacto)}`}>
                              ↑ {c.impacto}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* ── Estrutura Tab ── */}
                  {activeTab === 'estrutura' && (
                    <div>
                      <div className="estruturaGrid">
                        <div className="estruturaItem">
                          <div className="estruturaItemLabel">Grupo de Anúncio</div>
                          <div className="estruturaItemValue">{result.estrutura.nomeGrupoanuncio}</div>
                        </div>
                        <div className="estruturaItem">
                          <div className="estruturaItemLabel">Estratégia de Lances</div>
                          <div className="estruturaItemValue">{result.estrutura.estrategiaLances}</div>
                        </div>
                      </div>

                      <div className="sectionTitle" style={{ marginBottom: 8 }}>🔌 Extensões Recomendadas</div>
                      <div className="extensaoChips" style={{ marginBottom: 20 }}>
                        {result.estrutura.extensoes.map((ext, i) => (
                          <span className="extChip" key={i}>{ext}</span>
                        ))}
                      </div>

                      <div className="divider" />

                      <div className="sectionTitle" style={{ marginBottom: 12 }}>🎯 Dicas de Performance</div>
                      <div className="dicasList">
                        {result.estrutura.dicasPrincipais.map((d, i) => (
                          <div className="dicaItem" key={i}>
                            <div className="dicaNum">{i + 1}</div>
                            <span>{d}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}
