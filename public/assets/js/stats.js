// Números do vídeo. Calculados só aqui, por código; a IA nunca escreve número.

const RE_EMOJI = /\p{Extended_Pictographic}/u;
// Quadrados coloridos e afins: aparecem em resultado de joguinho, ninguém "usa".
const RUIDO_EMOJI = new Set(['🟩', '🟨', '🟥', '🟦', '🟧', '🟪', '🟫', '⬛', '⬜', '◼', '◻', '▪', '▫', '🔲', '🔳', '⚪', '⚫', '🔴', '🔵', '🟠', '🟡', '🟢', '🟣', '🟤']);
const RE_JOGO = /(wordle|termo|letreco|contexto|conexo|dueto|quarteto|\b\d\/6\b|#\d{2,})/i;
const RE_RISADA = /\b(k{3,}|(ha){2,}h?|(rs){2,}|hu(eh|e){2,}|aushau|kkk)\w*/i;
const RE_AMOR = /\b(te amo|amo voc[eê]|amo vc|meu amor|saudade)/i;

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('pt', { granularity: 'grapheme' }) : null;
function grafemas(t) { return seg ? [...seg.segment(t)].map(s => s.segment) : [...t]; }

export function ehMensagemDeJogo(texto) {
  let quadrados = 0;
  for (const g of grafemas(texto)) if (RUIDO_EMOJI.has(g.replace(/️/g, ''))) quadrados++;
  return quadrados >= 4 || (quadrados >= 1 && RE_JOGO.test(texto));
}

export function emojisDe(texto) {
  const out = new Set(); // conta uma vez por mensagem: 30 corações seguidos não viram ranking
  for (const g of grafemas(texto)) {
    if (!RE_EMOJI.test(g)) continue;
    const base = g.replace(/[\u{1F3FB}-\u{1F3FF}]/gu, ''); // tom de pele não muda o emoji
    if (RUIDO_EMOJI.has(base.replace(/️/g, ''))) continue;
    out.add(base);
  }
  return out;
}

const chaveDia = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export function calcularStats(mensagens, nomes) {
  const n = mensagens.length;
  if (!n) return null;
  const porAutor = new Map(), porDia = new Map(), porHora = new Array(24).fill(0), porSemana = new Array(7).fill(0);
  const emojis = new Map();
  let risadas = 0, amor = 0, midias = 0;

  for (const m of mensagens) {
    porAutor.set(m.autor, (porAutor.get(m.autor) || 0) + 1);
    const k = chaveDia(m.data);
    porDia.set(k, (porDia.get(k) || 0) + 1);
    porHora[m.data.getHours()]++;
    porSemana[m.data.getDay()]++;
    if (m.tipo === 'midia') midias++;
    if (m.tipo !== 'texto') continue;
    if (RE_RISADA.test(m.texto)) risadas++;
    if (RE_AMOR.test(m.texto)) amor++;
    if (ehMensagemDeJogo(m.texto)) continue;
    for (const e of emojisDe(m.texto)) emojis.set(e, (emojis.get(e) || 0) + 1);
  }

  const [diaRecorde, totalRecorde] = [...porDia.entries()].sort((a, b) => b[1] - a[1])[0];
  const hora = porHora.indexOf(Math.max(...porHora));
  const semana = porSemana.indexOf(Math.max(...porSemana));
  const autores = [...porAutor.entries()].sort((a, b) => b[1] - a[1]);
  const [ay, am, ad] = diaRecorde.split('-');
  const nome = a => (nomes && nomes[a]) || a;

  // Cada número tem uma chave; o roteiro só pode citar números por essas chaves.
  return {
    total_mensagens: { valor: n, rotulo: 'mensagens trocadas' },
    dias_conversando: { valor: porDia.size, rotulo: 'dias com conversa' },
    media_por_dia: { valor: Math.round(n / porDia.size), rotulo: 'mensagens por dia, em média' },
    dia_recorde: { valor: totalRecorde, rotulo: `mensagens em ${ad}/${am}/${ay}, o dia recorde`, data: `${ad}/${am}/${ay}` },
    horario_favorito: { valor: `${String(hora).padStart(2, '0')}h`, rotulo: 'o horário em que vocês mais conversam' },
    dia_semana_favorito: { valor: DIAS[semana], rotulo: 'o dia da semana mais animado' },
    risadas: { valor: risadas, rotulo: 'mensagens com risada' },
    declaracoes: { valor: amor, rotulo: 'vezes que rolou "te amo" ou saudade' },
    midias: { valor: midias, rotulo: 'fotos, áudios e figurinhas' },
    quem_mais_falou: {
      valor: nome(autores[0][0]),
      rotulo: 'quem mais mandou mensagem',
      ranking: autores.slice(0, 5).map(([a, v]) => ({ nome: nome(a), valor: v })),
    },
    emojis_top: {
      valor: [...emojis.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([e, v]) => ({ emoji: e, valor: v })),
      rotulo: 'os emojis mais usados',
    },
  };
}

// Versão curta para mandar à IA: só chave e texto pronto.
export function statsParaIA(stats) {
  const linhas = [];
  for (const [k, s] of Object.entries(stats)) {
    if (k === 'emojis_top') linhas.push(`${k}: ${s.valor.map(e => e.emoji).join(' ')}`);
    else linhas.push(`${k}: ${s.valor} ${s.rotulo}`);
  }
  return linhas.join('\n');
}
