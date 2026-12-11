// Lê só a conversa (.txt) de dentro do .zip exportado pelo WhatsApp, sem carregar a mídia.
// Com "Anexar mídia" o .zip do iPhone pode ter centenas de MB: carregar tudo estoura a memória do Safari.
// Aqui lemos o fim do arquivo (diretório central), achamos a entrada e descompactamos só ela.

const ERRO_ABRIR = 'Não conseguimos abrir esse .zip. No WhatsApp, exporte a conversa de novo escolhendo "Sem mídia" e envie o arquivo. No iPhone, você também pode tocar no .zip no app Arquivos e enviar o "_chat.txt" que aparece.';
const ERRO_SEM_TXT = 'Não achamos a conversa dentro desse .zip. No WhatsApp, abra a conversa, toque em Exportar conversa, escolha "Sem mídia" e envie o arquivo gerado.';

const erro = (msg, motivo) => Object.assign(new Error(msg), { motivo });
const bytes = async (blob, ini, fim) => new DataView(await blob.slice(ini, fim).arrayBuffer());
const decodificar = new TextDecoder('utf-8');
const CP437 = new TextDecoder('ibm866'); // só para nomes sem a marca UTF-8; serve para achar ".txt"

// Lista as entradas pelo diretório central (inclui ZIP64, para .zip de mais de 4 GB ou 65 mil arquivos).
export async function listarEntradas(blob) {
  const tam = blob.size;
  const cauda = Math.min(tam, 22 + 0xffff);
  const fim = await bytes(blob, tam - cauda, tam);
  let eocd = -1;
  for (let i = cauda - 22; i >= 0; i--) if (fim.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw erro(ERRO_ABRIR, 'zip_load');

  let total = fim.getUint16(eocd + 10, true);
  let cdTam = fim.getUint32(eocd + 12, true);
  let cdIni = fim.getUint32(eocd + 16, true);
  if (total === 0xffff || cdTam === 0xffffffff || cdIni === 0xffffffff) {
    const loc = eocd - 20;
    if (loc < 0 || fim.getUint32(loc, true) !== 0x07064b50) throw erro(ERRO_ABRIR, 'zip_load');
    const z64Ini = Number(fim.getBigUint64(loc + 8, true));
    const z64 = await bytes(blob, z64Ini, z64Ini + 56);
    if (z64.getUint32(0, true) !== 0x06064b50) throw erro(ERRO_ABRIR, 'zip_load');
    total = Number(z64.getBigUint64(32, true));
    cdTam = Number(z64.getBigUint64(40, true));
    cdIni = Number(z64.getBigUint64(48, true));
  }
  if (cdIni + cdTam > tam) throw erro(ERRO_ABRIR, 'zip_load');

  const cd = await bytes(blob, cdIni, cdIni + cdTam);
  const entradas = [];
  for (let p = 0, n = 0; n < total && p + 46 <= cd.byteLength; n++) {
    if (cd.getUint32(p, true) !== 0x02014b50) throw erro(ERRO_ABRIR, 'zip_load');
    const flags = cd.getUint16(p + 8, true);
    const metodo = cd.getUint16(p + 10, true);
    let comprimido = cd.getUint32(p + 20, true);
    let tamanho = cd.getUint32(p + 24, true);
    const nomeTam = cd.getUint16(p + 28, true), extraTam = cd.getUint16(p + 30, true), comTam = cd.getUint16(p + 32, true);
    let local = cd.getUint32(p + 42, true);
    const nomeBytes = new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nomeTam);
    const nome = (flags & 0x800 ? decodificar : CP437).decode(nomeBytes);
    // Campo extra ZIP64: só traz os valores que estouraram 32 bits, nesta ordem.
    for (let e = p + 46 + nomeTam, efim = e + extraTam; e + 4 <= efim;) {
      const id = cd.getUint16(e, true), len = cd.getUint16(e + 2, true);
      if (id === 0x0001) {
        let q = e + 4;
        if (tamanho === 0xffffffff) { tamanho = Number(cd.getBigUint64(q, true)); q += 8; }
        if (comprimido === 0xffffffff) { comprimido = Number(cd.getBigUint64(q, true)); q += 8; }
        if (local === 0xffffffff) { local = Number(cd.getBigUint64(q, true)); }
      }
      e += 4 + len;
    }
    entradas.push({ nome, metodo, comprimido, tamanho, local, criptografado: !!(flags & 1), pasta: nome.endsWith('/') });
    p += 46 + nomeTam + extraTam + comTam;
  }
  return entradas;
}

// A conversa: "_chat.txt" (iPhone) ou "Conversa do WhatsApp com X.txt" (Android).
// Um .txt de mídia (documento enviado na conversa) pode vir antes; por isso a ordem de preferência.
export function escolherConversa(entradas) {
  const txts = entradas.filter(e => !e.pasta && /\.txt$/i.test(e.nome) && !/(^|\/)(__MACOSX\/|\._)/.test(e.nome));
  const base = e => e.nome.split('/').pop();
  return txts.find(e => base(e) === '_chat.txt')
    || txts.find(e => /whatsapp|conversa|chat/i.test(base(e)))
    || txts.sort((a, b) => b.tamanho - a.tamanho)[0]
    || null;
}

export function suportaLeituraParcial() {
  try { new DecompressionStream('deflate-raw'); return true; } catch { return false; }
}

async function extrair(blob, ent) {
  if (ent.criptografado) throw erro(ERRO_ABRIR, 'zip_load');
  const cab = await bytes(blob, ent.local, ent.local + 30);
  if (cab.getUint32(0, true) !== 0x04034b50) throw erro(ERRO_ABRIR, 'zip_load');
  const ini = ent.local + 30 + cab.getUint16(26, true) + cab.getUint16(28, true);
  const dados = blob.slice(ini, ini + ent.comprimido);
  if (ent.metodo === 0) return decodificar.decode(await dados.arrayBuffer());
  if (ent.metodo !== 8) throw erro(ERRO_ABRIR, 'zip_load');
  const fluxo = dados.stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return decodificar.decode(await new Response(fluxo).arrayBuffer());
}

// carregarJSZip: só para navegadores sem DecompressionStream('deflate-raw') (Safari antes do 16.4).
export async function lerConversaDoZip(blob, carregarJSZip) {
  if (!suportaLeituraParcial() && carregarJSZip) {
    const JSZip = await carregarJSZip();
    const zip = await blob.arrayBuffer().then(b => JSZip.loadAsync(b)).catch(() => { throw erro(ERRO_ABRIR, 'zip_load'); });
    const ent = escolherConversa(Object.values(zip.files).map(f => ({ nome: f.name, pasta: f.dir, tamanho: f._data?.uncompressedSize || 0, f })));
    if (!ent) throw erro(ERRO_SEM_TXT, 'zip_no_txt');
    return ent.f.async('string');
  }
  const ent = escolherConversa(await listarEntradas(blob));
  if (!ent) throw erro(ERRO_SEM_TXT, 'zip_no_txt');
  try {
    return await extrair(blob, ent);
  } catch (e) {
    throw e.motivo ? e : erro(ERRO_ABRIR, 'zip_load');
  }
}

export const MENSAGENS_ZIP = { ERRO_ABRIR, ERRO_SEM_TXT };
