// Motor das cenas: desenha qualquer instante t do vídeo num canvas.
// É determinístico (mesmo t, mesmo quadro): a prévia e a exportação usam o mesmo código.

export const FORMATOS = { story: [1080, 1920], feed: [1080, 1350] };

export const PALETAS = {
  amor:          { fundo: ['#4a0c26', '#9c1440'], tinta: '#fff2f5', suave: '#ffc2d3', destaque: '#ff8fb0', baloesA: '#ffffff', baloesB: '#ffd3df', tintaBalao: '#2a0a17' },
  retrospectiva: { fundo: ['#062f30', '#0f5f57'], tinta: '#f3fbf7', suave: '#a9e3d3', destaque: '#f7c948', baloesA: '#ffffff', baloesB: '#d9f7ea', tintaBalao: '#0b2523' },
  memes:         { fundo: ['#ffe14d', '#ffc21a'], tinta: '#121212', suave: '#3d3200', destaque: '#ff2e74', baloesA: '#ffffff', baloesB: '#fff7cc', tintaBalao: '#121212' },
  amizade:       { fundo: ['#ff5a36', '#ff9b38'], tinta: '#fff8f0', suave: '#ffe0c2', destaque: '#2b176b', baloesA: '#ffffff', baloesB: '#ffe9d6', tintaBalao: '#2a140a' },
};

const FONTE_TITULO = '"Baloo 2", "Arial Black", sans-serif';
const FONTE_TEXTO = '"Nunito", "Segoe UI", Roboto, sans-serif';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const easeBack = x => { x = clamp(x); const c = 1.70158; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };

function quebrar(ctx, texto, largura, maxLinhas = 6) {
  const linhas = [];
  for (const par of String(texto).split('\n')) {
    let atual = '';
    for (const p of par.split(/\s+/)) {
      const teste = atual ? atual + ' ' + p : p;
      if (ctx.measureText(teste).width <= largura || !atual) atual = teste;
      else { linhas.push(atual); atual = p; }
    }
    if (atual) linhas.push(atual);
  }
  if (linhas.length > maxLinhas) {
    linhas.length = maxLinhas;
    linhas[maxLinhas - 1] = linhas[maxLinhas - 1].replace(/\s*\S*$/, '') + '…';
  }
  return linhas;
}

function retangulo(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fundo(ctx, W, H, pal, t, indice) {
  const g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, pal.fundo[0]);
  g.addColorStop(1, pal.fundo[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Formas grandes que derivam devagar: dão movimento sem distrair.
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = pal.destaque;
  const d = Math.sin(t * 0.4 + indice) * 40;
  ctx.beginPath(); ctx.arc(W * 0.9 + d, H * 0.12, W * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.08;
  ctx.fillStyle = pal.tinta;
  ctx.beginPath(); ctx.arc(W * 0.05 - d, H * 0.92, W * 0.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function textoCentral(ctx, W, H, texto, { tamanho, peso = 800, fonte = FONTE_TITULO, cor, y, entrada, maxLinhas = 5, largura = 0.82 }) {
  ctx.font = `${peso} ${tamanho}px ${fonte}`;
  const linhas = quebrar(ctx, texto, W * largura, maxLinhas);
  const alt = tamanho * 1.12;
  let y0 = y - (linhas.length * alt) / 2 + alt * 0.8;
  ctx.fillStyle = cor;
  ctx.textAlign = 'center';
  linhas.forEach((l, i) => {
    const e = easeOut((entrada - i * 0.08) * 2.2);
    ctx.globalAlpha = e;
    ctx.fillText(l, W / 2, y0 + i * alt + (1 - e) * 40);
  });
  ctx.globalAlpha = 1;
  return y0 + linhas.length * alt;
}

function formatarNumero(v) {
  return typeof v === 'number' ? v.toLocaleString('pt-BR') : String(v);
}

// ---- cenas ---------------------------------------------------------------

function cenaAbertura(ctx, W, H, c, d, p, pal) {
  const nomes = d.nomes.slice(0, 2).join('  &  ');
  ctx.font = `600 ${W * 0.034}px ${FONTE_TEXTO}`;
  ctx.fillStyle = pal.suave;
  ctx.textAlign = 'center';
  ctx.globalAlpha = easeOut(p * 3);
  ctx.fillText(nomes, W / 2, H * 0.36);
  ctx.globalAlpha = 1;
  textoCentral(ctx, W, H, c.texto, { tamanho: W * 0.105, cor: pal.tinta, y: H * 0.5, entrada: p * 1.6 });
  ctx.fillStyle = pal.destaque;
  const w = W * 0.18 * easeOut(p * 2 - 0.3);
  ctx.fillRect(W / 2 - w / 2, H * 0.63, w, W * 0.012);
}

function cenaNarracao(ctx, W, H, c, d, p, pal) {
  textoCentral(ctx, W, H, c.texto, { tamanho: W * 0.078, cor: pal.tinta, y: H * 0.5, entrada: p * 1.5, maxLinhas: 6 });
}

function cenaConversa(ctx, W, H, c, d, p, pal) {
  const msgs = (c.mensagens || []).map(id => d.mensagens[+String(id).slice(1)]).filter(Boolean);
  const pad = W * 0.06, larg = W * 0.78, fs = W * 0.052;
  const blocos = [];
  ctx.font = `500 ${fs}px ${FONTE_TEXTO}`;
  for (const m of msgs) {
    const linhas = quebrar(ctx, m.texto, larg - fs * 1.6, 5);
    const lw = Math.max(...linhas.map(l => ctx.measureText(l).width));
    blocos.push({ m, linhas, w: Math.max(lw, W * 0.18) + fs * 1.6, h: linhas.length * fs * 1.35 + fs * 2.6 });
  }
  const legendaH = c.texto ? W * 0.16 : 0;
  const totalH = blocos.reduce((a, b) => a + b.h + fs * 0.7, 0) + legendaH;
  let y = (H - totalH) / 2;

  if (c.texto) {
    ctx.font = `800 ${W * 0.055}px ${FONTE_TITULO}`;
    ctx.fillStyle = pal.tinta;
    ctx.textAlign = 'center';
    ctx.globalAlpha = easeOut(p * 3);
    const ls = quebrar(ctx, c.texto, W * 0.84, 2);
    ls.forEach((l, i) => ctx.fillText(l, W / 2, y + W * 0.05 + i * W * 0.062));
    ctx.globalAlpha = 1;
    y += legendaH;
  }

  blocos.forEach((b, i) => {
    const e = easeBack((p - 0.08 - i * 0.16) * 3.2);
    if (e <= 0) { y += b.h + fs * 0.7; return; }
    const direita = d.lado[b.m.autor] === 1;
    const x = direita ? W - pad - b.w : pad;
    ctx.save();
    ctx.globalAlpha = clamp(e);
    ctx.translate(x + (direita ? b.w : 0), y);
    ctx.scale(0.85 + 0.15 * e, 0.85 + 0.15 * e);
    ctx.translate(-(direita ? b.w : 0), 0);
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    retangulo(ctx, 0, 8, b.w, b.h, fs * 0.9); ctx.fill();
    ctx.fillStyle = direita ? pal.baloesB : pal.baloesA;
    retangulo(ctx, 0, 0, b.w, b.h, fs * 0.9); ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.destaque === '#2b176b' || pal.destaque === '#ff2e74' ? pal.destaque : pal.fundo[1];
    ctx.font = `700 ${fs * 0.72}px ${FONTE_TEXTO}`;
    ctx.fillText(d.nomeDe(b.m.autor), fs * 0.8, fs * 1.25);
    ctx.fillStyle = pal.tintaBalao;
    ctx.font = `500 ${fs}px ${FONTE_TEXTO}`;
    b.linhas.forEach((l, k) => ctx.fillText(l, fs * 0.8, fs * 2.45 + k * fs * 1.35));
    ctx.font = `400 ${fs * 0.6}px ${FONTE_TEXTO}`;
    ctx.globalAlpha *= 0.55;
    ctx.textAlign = 'right';
    const dt = b.m.data;
    ctx.fillText(`${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}/${String(dt.getFullYear()).slice(2)} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`, b.w - fs * 0.7, b.h - fs * 0.55);
    ctx.restore();
    y += b.h + fs * 0.7;
  });
}

function cenaNumero(ctx, W, H, c, d, p, pal) {
  const s = d.stats[c.stat];
  if (!s) return cenaNarracao(ctx, W, H, c, d, p, pal);
  let v = s.valor;
  if (typeof v === 'number') v = Math.round(v * easeOut(p * 1.8));
  const txt = formatarNumero(v);
  const tam = Math.min(W * 0.3, (W * 0.9) / Math.max(2, txt.length * 0.62));
  ctx.font = `800 ${tam}px ${FONTE_TITULO}`;
  ctx.fillStyle = pal.destaque === '#2b176b' ? pal.tinta : pal.destaque;
  ctx.textAlign = 'center';
  ctx.save();
  const e = easeBack(p * 3);
  ctx.translate(W / 2, H * 0.44);
  ctx.scale(e, e);
  ctx.fillText(txt, 0, tam * 0.35);
  ctx.restore();
  const yRot = textoCentral(ctx, W, H, s.rotulo, { tamanho: W * 0.048, peso: 600, fonte: FONTE_TEXTO, cor: pal.suave, y: H * 0.44 + tam * 0.75, entrada: p * 2 - 0.3, maxLinhas: 3 });
  if (c.texto) textoCentral(ctx, W, H, c.texto, { tamanho: W * 0.06, cor: pal.tinta, y: yRot + W * 0.12, entrada: p * 2 - 0.6, maxLinhas: 3 });
}

function cenaRanking(ctx, W, H, c, d, p, pal) {
  const r = d.stats.quem_mais_falou;
  const itens = r.ranking.slice(0, 5);
  const max = itens[0].valor;
  const x0 = W * 0.09, lw = W * 0.82, bh = W * 0.1;
  let y = H * 0.5 - (itens.length * bh * 1.9) / 2;
  if (c.texto) {
    textoCentral(ctx, W, H, c.texto, { tamanho: W * 0.062, cor: pal.tinta, y: y - W * 0.14, entrada: p * 2, maxLinhas: 3 });
  }
  itens.forEach((it, i) => {
    const e = easeOut((p - 0.1 - i * 0.1) * 2.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.tinta;
    ctx.font = `700 ${W * 0.042}px ${FONTE_TEXTO}`;
    ctx.globalAlpha = clamp(e * 2);
    ctx.fillText(it.nome, x0, y);
    ctx.fillStyle = i === 0 ? pal.destaque : pal.suave;
    retangulo(ctx, x0, y + W * 0.02, Math.max(bh * 0.6, lw * (it.valor / max) * e), bh * 0.7, bh * 0.2); ctx.fill();
    ctx.fillStyle = pal.tinta;
    ctx.textAlign = 'right';
    ctx.font = `800 ${W * 0.042}px ${FONTE_TITULO}`;
    ctx.fillText(formatarNumero(Math.round(it.valor * e)), x0 + lw, y);
    ctx.globalAlpha = 1;
    y += bh * 1.9;
  });
}

function cenaEmojis(ctx, W, H, c, d, p, pal) {
  const lista = d.stats.emojis_top.valor;
  if (!lista.length) return cenaNarracao(ctx, W, H, { texto: c.texto || 'Poucas palavras, muito sentimento' }, d, p, pal);
  if (c.texto) textoCentral(ctx, W, H, c.texto, { tamanho: W * 0.065, cor: pal.tinta, y: H * 0.24, entrada: p * 2, maxLinhas: 3 });
  const [top, ...resto] = lista;
  ctx.textAlign = 'center';
  ctx.save();
  const e = easeBack((p - 0.05) * 3);
  ctx.translate(W / 2, H * 0.47);
  ctx.scale(e, e);
  ctx.font = `${W * 0.3}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.fillText(top.emoji, 0, W * 0.1);
  ctx.restore();
  ctx.fillStyle = pal.tinta;
  ctx.font = `800 ${W * 0.05}px ${FONTE_TITULO}`;
  ctx.globalAlpha = easeOut(p * 3 - 0.4);
  ctx.fillText(`${formatarNumero(top.valor)} vezes`, W / 2, H * 0.47 + W * 0.22);
  ctx.globalAlpha = 1;
  const passo = W * 0.19, x0 = W / 2 - ((resto.length - 1) * passo) / 2;
  resto.forEach((it, i) => {
    const ei = easeBack((p - 0.3 - i * 0.08) * 3.5);
    if (ei <= 0) return;
    ctx.save();
    ctx.translate(x0 + i * passo, H * 0.47 + W * 0.42);
    ctx.scale(ei, ei);
    ctx.font = `${W * 0.11}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
    ctx.fillText(it.emoji, 0, 0);
    ctx.font = `700 ${W * 0.032}px ${FONTE_TEXTO}`;
    ctx.fillStyle = pal.suave;
    ctx.fillText(formatarNumero(it.valor), 0, W * 0.08);
    ctx.restore();
  });
}

function cenaEncerramento(ctx, W, H, c, d, p, pal) {
  textoCentral(ctx, W, H, c.texto, { tamanho: W * 0.085, cor: pal.tinta, y: H * 0.46, entrada: p * 1.6 });
  ctx.textAlign = 'center';
  ctx.fillStyle = pal.suave;
  ctx.globalAlpha = easeOut(p * 2 - 0.6);
  ctx.font = `600 ${W * 0.03}px ${FONTE_TEXTO}`;
  ctx.fillText('feito com bemvii.com.br', W / 2, H * 0.9);
  ctx.globalAlpha = 1;
}

const CENAS = { abertura: cenaAbertura, narracao: cenaNarracao, conversa: cenaConversa, numero: cenaNumero, ranking: cenaRanking, emojis: cenaEmojis, encerramento: cenaEncerramento };

function marcaDagua(ctx, W, H) {
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 3;
  ctx.font = `800 ${W * 0.09}px ${FONTE_TITULO}`;
  ctx.textAlign = 'center';
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  for (let k = -3; k <= 3; k++) {
    ctx.strokeText('PRÉVIA · bemvii', 0, k * W * 0.32);
    ctx.fillText('PRÉVIA · bemvii', 0, k * W * 0.32);
  }
  ctx.restore();
}

// Desenha o instante t (segundos). `dados` = { stats, mensagens, nomes, lado, nomeDe }.
export function desenharQuadro(ctx, { W, H, roteiro, dados, tema, duracao, t, previa = true }) {
  const pal = PALETAS[tema] || PALETAS.retrospectiva;
  const n = roteiro.length;
  const durCena = duracao / n;
  const i = Math.min(n - 1, Math.floor(t / durCena));
  const local = t - i * durCena;
  const p = local / durCena;
  ctx.save();
  fundo(ctx, W, H, pal, t, i);
  // Transição: a cena nova entra deslizando, a antiga sai com fade.
  const entrada = easeOut(local / 0.35);
  ctx.globalAlpha = entrada;
  ctx.translate(0, (1 - entrada) * H * 0.04);
  const fn = CENAS[roteiro[i].tipo] || cenaNarracao;
  try { fn(ctx, W, H, roteiro[i], dados, p, pal); } catch (e) { console.error(e); }
  ctx.restore();
  // Barras de progresso, como nos stories.
  const m = W * 0.04, g = W * 0.01, bw = (W - 2 * m - (n - 1) * g) / n;
  for (let k = 0; k < n; k++) {
    ctx.fillStyle = 'rgba(255,255,255,.3)';
    ctx.fillRect(m + k * (bw + g), W * 0.03, bw, W * 0.006);
    ctx.fillStyle = 'rgba(255,255,255,.95)';
    ctx.fillRect(m + k * (bw + g), W * 0.03, bw * (k < i ? 1 : k === i ? clamp(p) : 0), W * 0.006);
  }
  if (previa) marcaDagua(ctx, W, H);
  return i;
}
