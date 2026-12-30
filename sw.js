/* Guarda os arquivos do app para ele abrir sem internet. Os pedidos não passam por aqui. */
'use strict';

const CACHE = 'confeitaria-app-v7', ESPERA_REDE = 3000;
const ARQUIVOS = ['./', 'css/tailwind.css', 'css/fontes.css', 'css/estilos.css',
  'fonts/Atkinson-400.woff2', 'fonts/Atkinson-700.woff2', 'fonts/Fraunces-600.woff2', 'img/logo.png',
  ...['icones', 'config', 'utilitarios', 'armazenamento', 'produtos', 'telefone', 'clientes', 'interface', 'formulario', 'backup', 'eventos', 'sincronizacao', 'app']
    .map(nome => `js/${nome}.js`)];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(nomes => Promise.all(nomes.filter(n => n.startsWith('confeitaria-app-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim())
));

// Rede primeiro, para atualizações chegarem logo; a cópia guardada entra se a rede falhar ou demorar.
async function responder(request) {
  const cache = await caches.open(CACHE);
  const daRede = fetch(request, { cache: 'no-cache' }).then(async r => {
    if (r.ok) await cache.put(request, r.clone());
    return r;
  });
  const guardado = await cache.match(request, { ignoreSearch: true });
  if (!guardado) return daRede;
  const demora = new Promise(ok => setTimeout(ok, ESPERA_REDE, guardado));
  return Promise.race([daRede.catch(() => guardado), demora]);
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url), raiz = new URL('./', self.location).pathname;
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith(raiz + 'api/')) return;
  e.respondWith(responder(e.request));
});
