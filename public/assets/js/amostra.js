// Escolhe o trecho da conversa que vai para a IA. Só esse trecho sai do aparelho.
import { ehMensagemDeJogo } from './stats.js';

// Nada disso entra na amostra, mesmo que o direcionamento peça.
const SENSIVEL = [
  /(\+?55\s?)?\(?\d{2}\)?\s?9?\d{4}[-\s]?\d{4}/,            // telefone
  /[\w.+-]+@[\w-]+\.[\w.]+/,                                 // e-mail
  /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/,                        // CPF
  /\b\d{5}-?\d{3}\b/,                                        // CEP
  /\b(rua|avenida|av\.|alameda|travessa|apto|apartamento|bloco)\s+\S+/i, // endereço
  /r\$\s?\d|\b\d+\s?(reais|conto|pila)\b|\bpix\b|cart[ãa]o|boleto|senha|c[oó]digo de verifica/i, // dinheiro e acesso
  /\b(m[ée]dico|hospital|exame|rem[ée]dio|diagn[óo]stico|terapia|psiqui|ansiedade|depress|gr[áa]vida|aborto|c[âa]ncer|cirurgia|covid|internad)/i, // saúde
  /https?:\/\/|www\./i,                                      // links
  /\b(cpf|rg|cnh|passaporte)\b/i,
];
// Palavras de briga: a mensagem e as vizinhas ficam de fora.
const BRIGA = /\b(terminar|termina comigo|odeio voc|vai se f|vai tomar|idiota|babaca|desgra[çc]|cansei de voc|para de mentir|me deixa em paz|traiu|trai[çc][ãa]o|ci[úu]mes? doentio)/i;

const RE_RISADA = /k{3,}|(ha){2,}|(rs){2,}|hu(eh|e){2,}/i;
const RE_EMOJI = /\p{Extended_Pictographic}/u;
const RE_AFETO = /\b(te amo|amo voc|saudade|lembra quando|melhor (dia|amig|pessoa)|orgulho|obrigad[oa] por)/i;

const RISADA_SO = /^\s*(k{3,}|(ha){2,}h?|(rs){2,}|(hu(e|eh)){2,})\s*[!😂🤣]*\s*$/i;
const VAZIA = /^(ok|okk|blz|beleza|sim|s|n|não|nao|ss|aham|uhum|tá|ta|👍)\.?$/i;
export function ehSensivel(t) { return SENSIVEL.some(r => r.test(t)); }

function pontuar(m, prox) {
  if (m.tipo !== 'texto' || !m.texto) return -1;
  const t = m.texto, len = t.length;
  let p = 0;
  if (len >= 12 && len <= 220) p += 2; else if (len > 220) p -= 1;
  if (RE_EMOJI.test(t)) p += 1;
  if (RE_AFETO.test(t)) p += 3;
  if (/[?!]{2,}/.test(t)) p += 1;
  // Uma fala que fez o outro rir é ouro para memes e amizade.
  if (prox && prox.autor !== m.autor && RE_RISADA.test(prox.texto)) p += 3;
  if (RE_RISADA.test(t) && len < 15) p -= 1; // só "kkkk" vale pouco sozinho
  return p;
}

// Peso de cada fatia do período, conforme o tema.
function pesoFatia(tema, f, total) {
  const x = total === 1 ? 1 : f / (total - 1); // 0 = começo do período, 1 = fim
  if (tema === 'amor') return 1.6 - 1.2 * Math.sin(Math.PI * x); // começo e fim pesam mais
  return 0.5 + 2 * x * x; // retrospectiva, amizade e memes: o recente manda
}

export function montarAmostra(mensagens, { tema = 'retrospectiva', limite = 45000, fatias = 12, nomes = {} } = {}) {
  const n = mensagens.length;
  if (!n) return { texto: '', ids: new Set() };

  // 1. Marca o que nunca pode sair.
  const bloqueada = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const t = mensagens[i].texto;
    if (!t || ehMensagemDeJogo(t) || ehSensivel(t)) bloqueada[i] = true;
    if (BRIGA.test(t)) for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) bloqueada[j] = true;
  }

  // 2. Divide o período em fatias de tempo e distribui o orçamento de caracteres.
  const t0 = +mensagens[0].data, t1 = +mensagens[n - 1].data;
  const passo = Math.max(1, (t1 - t0) / fatias);
  const grupos = Array.from({ length: fatias }, () => []);
  for (let i = 0; i < n; i++) grupos[Math.min(fatias - 1, Math.floor((+mensagens[i].data - t0) / passo))].push(i);
  const pesos = grupos.map((g, f) => (g.length ? pesoFatia(tema, f, fatias) : 0));
  const somaPesos = pesos.reduce((a, b) => a + b, 0) || 1;

  const escolhidas = new Set();
  // Formato compacto: nome vira letra, data só quando o dia muda. Cabe ~45% mais conversa no mesmo tamanho.
  const sigla = {};
  for (let i = 0; i < n; i++) {
    const a = mensagens[i].autor;
    if (!(a in sigla)) { const k = Object.keys(sigla).length; sigla[a] = k < 26 ? String.fromCharCode(65 + k) : `P${k + 1}`; }
  }
  const formatar = i => `m${i} ${sigla[mensagens[i].autor]}: ${mensagens[i].texto.replace(/\n/g, ' / ')}`;
  const dia = d => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;

  // 3. Em cada fatia, pega os melhores momentos com um pouco de contexto em volta.
  grupos.forEach((g, f) => {
    let orcamento = (limite * pesos[f]) / somaPesos;
    const ranking = g.filter(i => !bloqueada[i])
      .map(i => [i, pontuar(mensagens[i], mensagens[i + 1])])
      .filter(([, p]) => p > 0)
      .sort((a, b) => b[1] - a[1]);
    for (const [i] of ranking) {
      if (orcamento <= 0) break;
      for (let j = i - 2; j <= i + 2; j++) {
        if (j < 0 || j >= n || bloqueada[j] || escolhidas.has(j) || mensagens[j].tipo !== 'texto') continue;
        escolhidas.add(j);
        orcamento -= formatar(j).length + 4; // + folga para as linhas de data e "…"
      }
    }
  });

  const ordem = [...escolhidas].sort((a, b) => a - b);
  const linhas = [];
  const mostradas = new Set();
  let anterior = -2, diaAtual = '';
  for (const i of ordem) {
    const m = mensagens[i];
    // Risada sozinha logo depois de outra pessoa vira marca na fala anterior: mostra o que fez rir sem gastar uma linha.
    if (RISADA_SO.test(m.texto) && anterior === i - 1 && mensagens[i - 1].autor !== m.autor && linhas.length) {
      linhas[linhas.length - 1] += ` [${sigla[m.autor]} riu]`; anterior = i; continue;
    }
    if (VAZIA.test(m.texto.trim())) { anterior = i; continue; }
    const d = dia(m.data);
    if (d !== diaAtual) { linhas.push(`== ${d}`); diaAtual = d; }
    else if (i !== anterior + 1) linhas.push('…');
    linhas.push(formatar(i));
    mostradas.add(i);
    anterior = i;
  }
  const usados = Object.keys(sigla).filter(a => ordem.some(i => mensagens[i].autor === a));
  const cabecalho = 'Pessoas: ' + usados.map(a => `${sigla[a]} = ${nomes[a] || a}`).join(', ');
  return { texto: [cabecalho, ...linhas].join('\n'), ids: mostradas };
}

export function filtrarPeriodo(mensagens, inicio, fim) {
  const a = inicio ? new Date(inicio + 'T00:00:00') : null;
  const b = fim ? new Date(fim + 'T23:59:59') : null;
  return mensagens.filter(m => (!a || m.data >= a) && (!b || m.data <= b)).map((m, i) => ({ ...m, i }));
}
