// Service worker do bemvii. Faz uma coisa só: receber a conversa que a pessoa
// compartilha pelo WhatsApp com o app instalado (Android, Web Share Target).
//
// Privacidade: o arquivo é interceptado aqui, no aparelho, e guardado no cache
// local só até a página o ler. Ele nunca chega ao servidor. Se este worker não
// estiver ativo, o servidor responde /compartilhar com um redirecionamento sem
// ler o corpo (regra no .htaccess), e a página pede para escolher o arquivo.
//
// Não guarda páginas em cache: o site continua vindo sempre da rede.

const CAIXA = 'bemvii-compartilhado';
const CHAVE = '/_compartilhado';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'POST' || url.origin !== self.location.origin || url.pathname !== '/compartilhar') return;
  e.respondWith(receber(e.request));
});

async function receber(pedido) {
  try {
    const dados = await pedido.formData();
    const arquivos = dados.getAll('conversa').filter(a => a && typeof a === 'object' && a.size > 0);
    if (!arquivos.length) return Response.redirect('/?compartilhado=vazio', 303);
    // Vários arquivos (conversa + fotos): fica com o maior .zip/.txt, ou o maior de todos.
    const bom = arquivos.filter(a => /\.(zip|txt)$/i.test(a.name) || /zip|text\/plain/.test(a.type));
    const arquivo = (bom.length ? bom : arquivos).sort((a, b) => b.size - a.size)[0];
    const caixa = await caches.open(CAIXA);
    await caixa.put(CHAVE, new Response(arquivo, {
      headers: { 'Content-Type': arquivo.type || 'application/octet-stream', 'X-Nome': encodeURIComponent(arquivo.name || 'conversa') },
    }));
    return Response.redirect('/?compartilhado=1', 303);
  } catch {
    return Response.redirect('/?compartilhado=erro', 303);
  }
}
