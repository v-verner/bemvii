// Guarda a prévia atual no próprio aparelho (IndexedDB), para ela sobreviver a uma recarga da aba:
// no celular, sair para pagar o Pix no app do banco costuma recarregar a página.
// Nada daqui vai para o servidor. Vale por 7 dias e some ao trocar de arquivo.
const BANCO = 'benvii', LOJA = 'video', CHAVE = 'atual';
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;

function abrir() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
    r.onblocked = () => falha(new Error('IndexedDB bloqueado'));
  });
}

async function operar(modo, fn) {
  const db = await abrir();
  try {
    return await new Promise((ok, falha) => {
      const tx = db.transaction(LOJA, modo);
      const pedido = fn(tx.objectStore(LOJA));
      tx.oncomplete = () => ok(pedido?.result);
      tx.onerror = tx.onabort = () => falha(tx.error);
    });
  } finally {
    db.close();
  }
}

// Navegador sem IndexedDB ou com armazenamento bloqueado: o site segue funcionando, só não guarda.
export async function guardarVideo(dados) {
  try { await operar('readwrite', s => s.put({ ...dados, ts: Date.now() }, CHAVE)); return true; } catch { return false; }
}

export async function lerVideo() {
  try {
    const v = await operar('readonly', s => s.get(CHAVE));
    if (!v) return null;
    if (!v.ts || Date.now() - v.ts > VALIDADE_MS) { await apagarVideo(); return null; }
    return v;
  } catch { return null; }
}

export async function apagarVideo() {
  try { await operar('readwrite', s => s.delete(CHAVE)); } catch { /* nada */ }
}
