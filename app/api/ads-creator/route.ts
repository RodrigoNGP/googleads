import OpenAI from 'openai';
import { NextResponse } from 'next/server';

const client = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: 'https://openrouter.ai/api/v1',
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { produto, descricao, url, publico, localizacao, objetivo } = body;

    if (!produto || !descricao || !publico || !objetivo) {
      return NextResponse.json({ error: 'Campos obrigatórios ausentes.' }, { status: 400 });
    }

    const systemPrompt = `Você é um especialista sênior em Google Ads com mais de 10 anos de experiência criando campanhas de alto desempenho. Você domina:
- Estratégias de palavras-chave e match types
- Copywriting persuasivo dentro dos limites de caracteres do Google Ads
- Otimização de Quality Score
- Estrutura de campanhas de Search

REGRAS ABSOLUTAS DE CARACTERES (Google Ads obriga):
- Títulos: MÁXIMO 30 caracteres cada (conte espaços e pontuação)
- Descrições: MÁXIMO 90 caracteres cada (conte espaços e pontuação)
- Se ultrapassar, o Google REJEITA o anúncio

Retorne APENAS JSON válido, sem markdown, sem texto extra.`;

    const userPrompt = `Crie uma campanha completa de Google Ads para:

Produto/Serviço: ${produto}
Descrição: ${descricao}
URL da Landing Page: ${url || 'Não informada'}
Público-alvo: ${publico}
Localização: ${localizacao || 'Brasil'}
Objetivo: ${objetivo}

Retorne este JSON (preencha todos os campos):

{
  "palavrasChave": [
    {
      "termo": "palavra-chave aqui",
      "tipo": "Exata",
      "intencao": "Compra",
      "volumeEstimado": "Alto",
      "competicao": "Alta",
      "cpcEstimado": "R$ 2,50"
    }
  ],
  "palavrasNegativas": ["palavra1", "palavra2"],
  "titulos": [
    {
      "texto": "Título máx 30 chars",
      "chars": 19,
      "destaque": "CTR alto"
    }
  ],
  "descricoes": [
    {
      "texto": "Descrição persuasiva aqui com até 90 caracteres contando espaços",
      "chars": 63,
      "destaque": "Foco em conversão"
    }
  ],
  "qualityScore": {
    "estimativa": 8,
    "classificacao": "Bom",
    "fatores": [
      {
        "fator": "Relevância do Anúncio",
        "status": "Alta",
        "dica": "O que fazer para melhorar"
      }
    ],
    "checklist": [
      {
        "item": "Palavra-chave principal no título",
        "feito": true,
        "impacto": "Alto"
      }
    ]
  },
  "estrutura": {
    "nomeGrupoanuncio": "Nome sugerido",
    "estrategiaLances": "CPC Manual",
    "extensoes": ["Sitelinks", "Callout"],
    "dicasPrincipais": ["Dica 1 para melhorar performance", "Dica 2"]
  }
}

OBRIGAÇÕES:
- Gere EXATAMENTE 15 títulos, cada um com MÁXIMO 30 caracteres (verifique dois vezes antes de retornar)
- Gere EXATAMENTE 4 descrições, cada uma com MÁXIMO 90 caracteres (verifique dois vezes)
- Gere 20+ palavras-chave com mix de tipos: Exata, Frase e Ampla
- Gere 10+ palavras negativas relevantes
- Tipos de intenção: Compra, Pesquisa, Informação, Navegação
- Status do Quality Score fator: Alta, Média, Baixa
- Tudo em português do Brasil
- JSON sem markdown, direto`;

    const completion = await client.chat.completions.create({
      model: 'gpt-4o',
      max_tokens: 4096,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const raw = completion.choices[0]?.message?.content ?? '';

    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return NextResponse.json({ error: 'Erro ao processar resposta da IA. Tente novamente.' }, { status: 500 });
    }

    // Enforce character limits server-side as safety net
    if (data.titulos) {
      data.titulos = data.titulos.map((t: { texto: string; chars: number; destaque: string }) => ({
        ...t,
        texto: t.texto.slice(0, 30),
        chars: t.texto.slice(0, 30).length,
      }));
    }
    if (data.descricoes) {
      data.descricoes = data.descricoes.map((d: { texto: string; chars: number; destaque: string }) => ({
        ...d,
        texto: d.texto.slice(0, 90),
        chars: d.texto.slice(0, 90).length,
      }));
    }

    return NextResponse.json(data);
  } catch (err) {
    console.error('ads-creator error:', err);
    return NextResponse.json({ error: 'Erro interno. Verifique a chave da API.' }, { status: 500 });
  }
}
