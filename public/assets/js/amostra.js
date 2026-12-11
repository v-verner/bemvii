// Escolhe o trecho da conversa que vai para a IA. Só esse trecho sai do aparelho.
import { ehMensagemDeJogo } from './stats.js?v=dev';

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
// No tema amor, o que mais vale é carinho do presente: declaração, apelido, elogio, cuidado, planos. Saudade vale pouco.
const RE_AMOR = /\b(te amo|amo (voc|vc|tu)|apaixonad|meu amor|minha vida|meu bem|mozão|mozao|amorzinho|vida minha|lind[oa] demais|t[ãa]o lind|casa comigo|nossa casa|nosso futuro|nosso (dia|cantinho)|chegou bem|se cuida|cuida de voc|sorte de te ter|minha pessoa|meu lugar)|❤|♥|😍|🥰|😘|💕|💖|💘/i;
const RE_SAUDADE = /\bsaudade/i;

const RISADA_SO = /^\s*(k{3,}|(ha){2,}h?|(rs){2,}|(hu(e|eh)){2,})\s*[!😂🤣]*\s*$/i;
const VAZIA = /^(ok|okk|blz|beleza|sim|s|n|não|nao|ss|aham|uhum|tá|ta|👍)\.?$/i;
export function ehSensivel(t) { return SENSIVEL.some(r => r.test(t)); }

function pontuar(m, prox, tema) {
  if (m.tipo !== 'texto' || !m.texto) return -1;
  const t = m.texto, len = t.length;
  let p = 0;
  if (len >= 12 && len <= 220) p += 2; else if (len > 220) p -= 1;
  if (RE_EMOJI.test(t)) p += 1;
  if (tema === 'amor') {
    if (RE_AMOR.test(t)) p += 4;
    else if (RE_AFETO.test(t) && !RE_SAUDADE.test(t)) p += 2;
    if (RE_SAUDADE.test(t)) p -= 1; // saudade não some, mas deixa de ser o assunto principal
  } else if (RE_AFETO.test(t)) p += 3;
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

// Como a fala vai escrita na amostra (o vídeo sempre mostra a fala original, inteira).
// Risada comprida, letra esticada e emoji repetido dizem o mesmo com menos: "kkkkkkkkk" vira "kk", "😂😂😂😂" vira "😂".
const TETO_FALA = 240;
export function enxugar(t) {
  let x = t.replace(/\s*\n\s*/g, ' / ')
    .replace(/(\p{Extended_Pictographic}️?)(?:\s*\1)+/gu, '$1')
    .replace(/(ha){3,}h?/gi, 'haha').replace(/(rs){3,}/gi, 'rsrs')
    .replace(/(\p{L})\1{2,}/gu, '$1$1').replace(/([!?.])\1{2,}/g, '$1$1')
    .replace(/\s+/g, ' ').trim();
  if (x.length > TETO_FALA) x = x.slice(0, TETO_FALA).replace(/\s+\S*$/, '') + '…';
  return x;
}
// Falas que dizem a mesma coisa ("bom dia", "bom diaa ☀️") entram uma vez por fatia do período:
// continuam aparecendo ao longo do ano, mas o espaço vai para assunto novo.
const chaveRepetida = t => enxugar(t).toLowerCase().replace(/[\p{Extended_Pictographic}️\p{P}\s]+/gu, ' ').trim();

/**
 * Formato da amostra (cada símbolo custa tokens, então é o mínimo que a IA ainda lê sem errar):
 *   Pessoas: A = Marina, B = Rafa
 *   #5/3/26            abre um dia (o ano aparece no primeiro dia e quando muda)
 *   12A hoje tem pizza?   número da fala colado na letra de quem falou
 *   …                  salto dentro do mesmo dia
 * O número é sequencial dentro da amostra (curto); `mapa[número]` diz qual mensagem do período ele é.
 */
export function montarAmostra(mensagens, { tema = 'retrospectiva', limite = 45000, fatias = 12, nomes = {} } = {}) {
  const n = mensagens.length;
  if (!n) return { texto: '', ids: new Set(), mapa: [] };

  // 1. Marca o que nunca pode sair.
  const bloqueada = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const t = mensagens[i].texto;
    if (!t || ehMensagemDeJogo(t) || ehSensivel(t)) bloqueada[i] = true;
    if (BRIGA.test(t)) for (let j = Math.max(0, i - 6); j <= Math.min(n - 1, i + 6); j++) bloqueada[j] = true;
  }

  // 2. Divide o período em fatias de tempo e distribui o orçamento de caracteres.
  // Menor e maior horário, não a primeira e a última linha: o iPhone às vezes grava as falas fora de ordem.
  let t0 = Infinity, t1 = -Infinity;
  for (const m of mensagens) { const t = +m.data; if (t < t0) t0 = t; if (t > t1) t1 = t; }
  const passo = Math.max(1, (t1 - t0) / fatias);
  const grupos = Array.from({ length: fatias }, () => []);
  for (let i = 0; i < n; i++) grupos[Math.min(fatias - 1, Math.floor((+mensagens[i].data - t0) / passo))].push(i);
  const pesos = grupos.map((g, f) => (g.length ? pesoFatia(tema, f, fatias) : 0));
  const somaPesos = pesos.reduce((a, b) => a + b, 0) || 1;

  const sigla = {};
  for (let i = 0; i < n; i++) {
    const a = mensagens[i].autor;
    if (!(a in sigla)) { const k = Object.keys(sigla).length; sigla[a] = k < 26 ? String.fromCharCode(65 + k) : `P${k + 1}`; }
  }
  const curto = new Map(); // texto enxuto de cada fala, calculado uma vez
  const texto = i => { let x = curto.get(i); if (x === undefined) { x = enxugar(mensagens[i].texto); curto.set(i, x); } return x; };
  // Fala que não vira linha: "ok" solto some; risada solta vira marca na fala anterior.
  const some = i => VAZIA.test(mensagens[i].texto.trim());
  const soRisada = i => RISADA_SO.test(mensagens[i].texto);

  // 3. Em cada fatia, pega os melhores momentos com um pouco de contexto em volta.
  const escolhidas = new Set();
  grupos.forEach((g, f) => {
    const vistas = new Set();
    let orcamento = (limite * pesos[f]) / somaPesos;
    const ranking = g.filter(i => !bloqueada[i])
      .map(i => [i, pontuar(mensagens[i], mensagens[i + 1], tema)])
      .filter(([, p]) => p > 0)
      .sort((a, b) => b[1] - a[1]);
    for (const [i] of ranking) {
      if (orcamento <= 0) break;
      if (vistas.has(chaveRepetida(mensagens[i].texto))) continue; // momento repetido: não puxa nem o contexto
      for (let j = i - 2; j <= i + 2; j++) {
        if (j < 0 || j >= n || bloqueada[j] || escolhidas.has(j) || mensagens[j].tipo !== 'texto') continue;
        if (some(j)) continue; // não entra e não gasta espaço
        if (soRisada(j)) { escolhidas.add(j); orcamento -= 8; continue; }
        const chave = chaveRepetida(mensagens[j].texto);
        if (vistas.has(chave)) continue;
        vistas.add(chave);
        escolhidas.add(j);
        orcamento -= texto(j).length + 8; // número, letra, quebra de linha e folga para as linhas de dia e "…"
      }
    }
  });

  const ordem = [...escolhidas].sort((a, b) => a - b);
  const linhas = [];
  const mostradas = new Set();
  const mapa = [null]; // os números começam em 1
  let anterior = -2, diaAtual = '', anoAtual = -1;
  for (const i of ordem) {
    const m = mensagens[i];
    if (soRisada(i)) {
      // Risada sozinha logo depois de outra pessoa vira marca na fala anterior: mostra o que fez rir sem gastar uma linha.
      if (anterior === i - 1 && mensagens[i - 1].autor !== m.autor && linhas.length && !linhas[linhas.length - 1].endsWith('riu]')) linhas[linhas.length - 1] += ` [${sigla[m.autor]} riu]`;
      continue;
    }
    const d = `${m.data.getDate()}/${m.data.getMonth() + 1}`;
    if (d !== diaAtual || m.data.getFullYear() !== anoAtual) {
      linhas.push(`#${d}` + (m.data.getFullYear() !== anoAtual ? `/${String(m.data.getFullYear()).slice(2)}` : ''));
      diaAtual = d; anoAtual = m.data.getFullYear();
    } else if (i - anterior > 3) linhas.push('…'); // um "ok" ou risada pulados no meio não contam como salto
    linhas.push(`${mapa.length}${sigla[m.autor]} ${texto(i)}`);
    mapa.push(i);
    mostradas.add(i);
    anterior = i;
  }
  const usados = Object.keys(sigla).filter(a => ordem.some(i => mensagens[i].autor === a));
  const cabecalho = 'Pessoas: ' + usados.map(a => `${sigla[a]} = ${nomes[a] || a}`).join(', ');
  return { texto: [cabecalho, ...linhas].join('\n'), ids: mostradas, mapa };
}

// O roteiro guarda as falas como "m" + posição no período (é o que a prévia e o vídeo usam);
// a IA vê e devolve os números curtos da amostra. Estas duas funções fazem a ida e a volta.
export function idsDoPeriodo(cenas, mapa) {
  if (!mapa?.length) return cenas;
  return cenas.map(c => ({ ...c, mensagens: (c.mensagens || []).map(id => { const i = mapa[+String(id).replace(/\D.*$/, '')]; return i == null ? id : `m${i}`; }) }));
}
export function idsDaAmostra(cenas, mapa) {
  if (!mapa?.length) return cenas;
  const volta = new Map(mapa.map((i, k) => [i, k]));
  return cenas.map(c => ({ ...c, mensagens: (c.mensagens || []).map(id => { const k = volta.get(+String(id).slice(1)); return k == null ? id : String(k); }) }));
}

export function filtrarPeriodo(mensagens, inicio, fim) {
  const a = inicio ? new Date(inicio + 'T00:00:00') : null;
  const b = fim ? new Date(fim + 'T23:59:59') : null;
  return mensagens.filter(m => (!a || m.data >= a) && (!b || m.data <= b)).map((m, i) => ({ ...m, i }));
}
