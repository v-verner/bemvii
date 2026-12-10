// Leitor de exportações do WhatsApp (Android e iPhone, pt-BR e en).
// Roda no aparelho da pessoa: nada daqui vai para o servidor.

const INVISIVEIS = /[‎‏‪-‮⁦-⁩﻿]/g;

// [10/12/2025, 14:32:05] Nome: texto   (iPhone)
const RE_IOS = /^\[(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\]\s(.*)$/;
// 10/12/2025 14:32 - Nome: texto      (Android)
const RE_AND = /^(\d{1,2})[\/.](\d{1,2})[\/.](\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?)?\s[-–]\s(.*)$/;

const MIDIA = [
  /^<m[íi]dia oculta>$/i, /^<media omitted>$/i, /omitted$/i, /ocultad[oa]$/i,
  /^(imagem|v[íi]deo|[áa]udio|figurinha|gif|documento|sticker|image|video|audio)\s+(ocultad[oa]|omitted)/i,
  /arquivo anexado/i, /<anexado:/i, /^null$/, /\.(jpg|jpeg|png|webp|opus|mp4|pdf|vcf)\s*\(arquivo anexado\)$/i,
];
const APAGADA = [/mensagem (foi )?apagada/i, /voc[êe] apagou esta mensagem/i, /this message was deleted/i, /you deleted this message/i];
const EDITADA = /\s*<(esta mensagem foi editada|this message was edited|mensagem editada)>\s*$/i;

function limpar(linha) { return linha.replace(INVISIVEIS, '').replace(/\r$/, ''); }

function montarData(p1, p2, ano, h, min, seg, ampm, ordem) {
  let dia = +p1, mes = +p2;
  if (ordem === 'mdy') { dia = +p2; mes = +p1; }
  let a = +ano; if (a < 100) a += 2000;
  let hora = +h;
  if (ampm) {
    const pm = /p/i.test(ampm);
    if (pm && hora < 12) hora += 12;
    if (!pm && hora === 12) hora = 0;
  }
  return new Date(a, mes - 1, dia, hora, +min, +(seg || 0));
}

// Descobre se a data é dia/mês ou mês/dia olhando valores > 12.
function detectarOrdem(linhas) {
  let dmy = 0, mdy = 0;
  for (const l of linhas) {
    const m = RE_IOS.exec(l) || RE_AND.exec(l);
    if (!m) continue;
    if (+m[1] > 12) dmy++;
    if (+m[2] > 12) mdy++;
    if (dmy + mdy > 50) break;
  }
  return mdy > dmy ? 'mdy' : 'dmy';
}

export function parseConversa(texto) {
  const linhas = texto.split('\n').map(limpar);
  const ordem = detectarOrdem(linhas);
  const msgs = [];
  let formato = null;
  let atual = null;

  for (const linha of linhas) {
    const m = RE_IOS.exec(linha) || RE_AND.exec(linha);
    if (m) {
      formato = formato || (linha.startsWith('[') ? 'iphone' : 'android');
      const data = montarData(m[1], m[2], m[3], m[4], m[5], m[6], m[7], ordem);
      const resto = m[8];
      const sep = resto.indexOf(': ');
      if (sep <= 0 || isNaN(data)) { atual = null; continue; } // mensagem do sistema
      atual = { data, autor: resto.slice(0, sep).trim(), texto: resto.slice(sep + 2) };
      msgs.push(atual);
    } else if (atual && linha.trim()) {
      atual.texto += '\n' + linha; // mensagem em várias linhas
    }
  }

  const saida = [];
  for (const m of msgs) {
    let t = m.texto.replace(EDITADA, '').trim();
    const tipo = MIDIA.some(r => r.test(t)) ? 'midia' : APAGADA.some(r => r.test(t)) ? 'apagada' : 'texto';
    if (tipo !== 'texto') t = '';
    saida.push({ i: saida.length, data: m.data, autor: m.autor, texto: t, tipo });
  }
  return { mensagens: saida, formato, ordem };
}

// Nome de contato não salvo vira um rótulo neutro: nunca mostrar telefone.
export function nomeExibicao(autor, indice) {
  if (/^[+\d][\d\s().-]{7,}$/.test(autor)) return `Contato ${indice + 1}`;
  return autor;
}

export function participantes(mensagens) {
  const cont = new Map();
  for (const m of mensagens) cont.set(m.autor, (cont.get(m.autor) || 0) + 1);
  return [...cont.entries()].sort((a, b) => b[1] - a[1]).map(([autor, total]) => ({ autor, total }));
}
