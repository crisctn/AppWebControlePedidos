/* Ponto de entrada: sincronização entre abas e com o servidor, atualização periódica e primeira renderização */
'use strict';

window.addEventListener('storage', e => {
  if (e.key === CHAVE) { pedidos = carregar(); render(); }
  if (e.key === CHAVE_PRODUTOS) { produtos = carregarProdutos(); produtosMudaram(); }
  if (e.key === CHAVE_CLIENTES) { clientes = carregarClientes(); clientesMudaram(); }
});
// Atualiza as etiquetas de urgência sem fechar um seletor que esteja em uso.
const renderSeLivre = () => { if (!document.hidden && !document.activeElement?.matches('select') && !document.querySelector('dialog[open]')) render(); };
setInterval(renderSeLivre, 60000);
document.addEventListener('visibilitychange', renderSeLivre);
icones(); render(); iniciarSincronizacao();
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(console.error);
