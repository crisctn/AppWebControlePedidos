/* Ponto de entrada: sincronização, atualização periódica e primeira renderização */
'use strict';

window.addEventListener('storage', e => { if (e.key === CHAVE) { pedidos = carregar(); render(); } });
// Atualiza as etiquetas de urgência sem fechar um seletor que esteja em uso.
const renderSeLivre = () => { if (!document.hidden && !document.activeElement?.matches('select') && !document.querySelector('dialog[open]')) render(); };
setInterval(renderSeLivre, 60000);
document.addEventListener('visibilitychange', renderSeLivre);
icones(); render();
