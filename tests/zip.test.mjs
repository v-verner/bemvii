// Leitura do .zip exportado pelo WhatsApp: acha o _chat.txt e não lê a mídia.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { lerConversaDoZip, listarEntradas, escolherConversa } from '../public/assets/js/zip.js';
import { parseConversa } from '../public/assets/js/parser.js';
import { montarZip, zipIphone, midiaFicticia } from './montar-zip.mjs';

const conversa = readFileSync(new URL('./fixtures/casal-iphone.txt', import.meta.url));
const android = readFileSync(new URL('./fixtures/casal-android.txt', import.meta.url));
const esperado = new TextDecoder().decode(conversa);

// Blob que conta quantos bytes foram de fato lidos.
function contado(buf) {
  const blob = new Blob([buf]);
  const c = { lidos: 0 };
  const embrulhar = b => ({
    size: b.size,
    slice: (i, f) => embrulhar(b.slice(i, f)),
    arrayBuffer: () => { c.lidos += b.size; return b.arrayBuffer(); },
    stream: () => { c.lidos += b.size; return b.stream(); },
  });
  return [embrulhar(blob), c];
}

// iPhone sem mídia
{
  const txt = await lerConversaDoZip(new Blob([zipIphone(conversa)]));
  assert.equal(txt, esperado, 'iPhone sem mídia');
  assert.equal(parseConversa(txt).formato, 'iphone');
}

// iPhone com 40 MB de mídia: só o fim do arquivo e o _chat.txt são lidos
{
  const zip = zipIphone(conversa, 40);
  const [blob, c] = contado(zip);
  const txt = await lerConversaDoZip(blob);
  assert.equal(txt, esperado, 'iPhone com mídia');
  assert.ok(c.lidos < conversa.length + 200_000, `leu ${c.lidos} bytes de ${zip.length}`);
  console.log(`zip iPhone com mídia: ${(zip.length / 1e6).toFixed(1)} MB, lidos ${(c.lidos / 1e3).toFixed(0)} KB`);
}

// Preferência: _chat.txt vence um .txt de documento que vem antes e é maior
{
  const ent = await listarEntradas(new Blob([montarZip([
    { nome: 'relatorio enorme.txt', dados: Buffer.alloc(conversa.length * 2, 'a') },
    { nome: '_chat.txt', dados: conversa },
  ])]));
  assert.equal(escolherConversa(ent).nome, '_chat.txt');
}

// Android: nome com acento, data descriptor e entrada sem compressão
{
  for (const metodo of [0, 8]) {
    const zip = montarZip([
      { nome: 'IMG-20250603-WA0001.jpg', dados: midiaFicticia(300_000), metodo: 0 },
      { nome: 'Conversa do WhatsApp com Marina 💛.txt', dados: android, metodo, descritor: true },
    ]);
    assert.equal(await lerConversaDoZip(new Blob([zip])), new TextDecoder().decode(android), 'android método ' + metodo);
  }
}

// ZIP64 (o WhatsApp usa em .zip grandes)
assert.equal(await lerConversaDoZip(new Blob([montarZip([{ nome: '_chat.txt', dados: conversa }], { zip64: true })])), esperado, 'zip64');

// Sem .txt e arquivo corrompido: erro com motivo e instrução de exportar "Sem mídia"
for (const [buf, motivo] of [
  [montarZip([{ nome: 'foto.jpg', dados: midiaFicticia(1000) }]), 'zip_no_txt'],
  [Buffer.concat([Buffer.from('PK'), midiaFicticia(5000)]), 'zip_load'],
  [zipIphone(conversa).subarray(0, 4000), 'zip_load'],
]) {
  await assert.rejects(lerConversaDoZip(new Blob([buf])), e => e.motivo === motivo && /Sem mídia/.test(e.message), motivo);
}

// Navegador sem DecompressionStream('deflate-raw'): cai no JSZip, que também prefere o _chat.txt
{
  const JSZip = createRequire(import.meta.url)('../public/assets/vendor/jszip.min.js');
  const original = globalThis.DecompressionStream;
  globalThis.DecompressionStream = class { constructor() { throw new TypeError('sem deflate-raw'); } };
  try {
    let carregou = 0;
    const txt = await lerConversaDoZip(new Blob([zipIphone(conversa, 1)]), async () => { carregou++; return JSZip; });
    assert.equal(txt, esperado, 'reserva JSZip');
    assert.equal(carregou, 1);
  } finally {
    globalThis.DecompressionStream = original;
  }
}

console.log('zip: ok');
