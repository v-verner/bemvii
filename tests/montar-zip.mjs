// Monta .zip de teste no formato do WhatsApp, sem dependências.
// Uso na linha de comando: node tests/montar-zip.mjs saida.zip [MB de mídia fictícia]
import { deflateRawSync, crc32 } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

// entradas: [{ nome, dados: Buffer, metodo?: 0|8, descritor?: bool }]; zip64: força o fim em ZIP64.
export function montarZip(entradas, { zip64 = false } = {}) {
  const partes = [], central = [];
  let pos = 0;
  for (const e of entradas) {
    const nome = Buffer.from(e.nome, 'utf8');
    const metodo = e.metodo ?? 8;
    const dados = metodo === 8 ? deflateRawSync(e.dados) : e.dados;
    const crc = crc32(e.dados);
    const flags = 0x800 | (e.descritor ? 8 : 0);
    const loc = Buffer.alloc(30);
    loc.writeUInt32LE(0x04034b50, 0); loc.writeUInt16LE(20, 4); loc.writeUInt16LE(flags, 6); loc.writeUInt16LE(metodo, 8);
    if (!e.descritor) { loc.writeUInt32LE(crc, 14); loc.writeUInt32LE(dados.length, 18); loc.writeUInt32LE(e.dados.length, 22); }
    loc.writeUInt16LE(nome.length, 26);
    partes.push(loc, nome, dados);
    const inicio = pos;
    pos += 30 + nome.length + dados.length;
    if (e.descritor) {
      const d = Buffer.alloc(16);
      d.writeUInt32LE(0x08074b50, 0); d.writeUInt32LE(crc, 4); d.writeUInt32LE(dados.length, 8); d.writeUInt32LE(e.dados.length, 12);
      partes.push(d); pos += 16;
    }
    // Em ZIP64 o deslocamento vai no campo extra, como faz o WhatsApp com .zip grandes.
    const extra = zip64 ? Buffer.alloc(12) : Buffer.alloc(0);
    if (zip64) { extra.writeUInt16LE(1, 0); extra.writeUInt16LE(8, 2); extra.writeBigUInt64LE(BigInt(inicio), 4); }
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(flags, 8); c.writeUInt16LE(metodo, 10);
    c.writeUInt32LE(crc, 16); c.writeUInt32LE(dados.length, 20); c.writeUInt32LE(e.dados.length, 24);
    c.writeUInt16LE(nome.length, 28); c.writeUInt16LE(extra.length, 30);
    c.writeUInt32LE(zip64 ? 0xffffffff : inicio, 42);
    central.push(c, nome, extra);
  }
  const cd = Buffer.concat(central), cdIni = pos;
  const fim = [];
  if (zip64) {
    const z = Buffer.alloc(56);
    z.writeUInt32LE(0x06064b50, 0); z.writeBigUInt64LE(44n, 4); z.writeUInt16LE(45, 12); z.writeUInt16LE(45, 14);
    z.writeBigUInt64LE(BigInt(entradas.length), 24); z.writeBigUInt64LE(BigInt(entradas.length), 32);
    z.writeBigUInt64LE(BigInt(cd.length), 40); z.writeBigUInt64LE(BigInt(cdIni), 48);
    const l = Buffer.alloc(20);
    l.writeUInt32LE(0x07064b50, 0); l.writeBigUInt64LE(BigInt(cdIni + cd.length), 8); l.writeUInt32LE(1, 16);
    fim.push(z, l);
  }
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(zip64 ? 0xffff : entradas.length, 8); e.writeUInt16LE(zip64 ? 0xffff : entradas.length, 10);
  e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(zip64 ? 0xffffffff : cdIni, 16);
  return Buffer.concat([...partes, cd, ...fim, e]);
}

// Mídia fictícia: bytes pseudoaleatórios (não comprimem, como foto e vídeo de verdade).
export function midiaFicticia(bytes, semente = 1) {
  const b = Buffer.alloc(bytes);
  let x = semente;
  for (let i = 0; i < bytes; i++) { x = (x * 1103515245 + 12345) >>> 0; b[i] = x >>> 24; }
  return b;
}

// Como o iPhone: mídia primeiro, um documento .txt enviado na conversa, e o _chat.txt.
export function zipIphone(conversa, mbMidia = 0) {
  const ent = [];
  for (let i = 0; i < Math.ceil(mbMidia / 8); i++) {
    ent.push({ nome: `0000${i}-PHOTO-2025-06-03-08-44-05.jpg`, dados: midiaFicticia(Math.min(8, mbMidia - i * 8) * 1024 * 1024, i + 1), metodo: 0 });
  }
  ent.push({ nome: '00099-lista de compras.txt', dados: Buffer.from('arroz\nfeijão\n'.repeat(50)) });
  ent.push({ nome: '_chat.txt', dados: conversa });
  return montarZip(ent);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const [saida, mb = '0'] = process.argv.slice(2);
  const conversa = readFileSync(new URL('./fixtures/casal-iphone.txt', import.meta.url));
  writeFileSync(saida, zipIphone(conversa, Number(mb)));
  console.log(`${saida}: _chat.txt + ${mb} MB de mídia fictícia`);
}
