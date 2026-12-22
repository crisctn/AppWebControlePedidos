/* Exportar e restaurar backup (.json) */
'use strict';

$('btnExportar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({app:'confeitaria', versao:1, exportadoEm:new Date().toISOString(), pedidos}, null, 2)], {type:'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = `backup-pedidos-${hoje()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  try { localStorage.setItem(CHAVE_BKP, hoje()); } catch {}
  render(); toast('Backup gerado. Confira a pasta Downloads.');
};
$('btnRestaurar').onclick = () => $('arquivo').click();
$('arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let novos;
  try {
    const j = JSON.parse(await f.text());
    const arr = Array.isArray(j) ? j : j.pedidos;
    novos = arr.map(validar);
    if (novos.some(p => !p)) throw 0;
  } catch { return toast('Arquivo inválido. Nada foi alterado.'); }
  let modo = 'juntar';
  if (pedidos.length) modo = await perguntar(`O backup tem ${novos.length} pedido(s) e este aparelho tem ${pedidos.length}. Como restaurar?`,
    [['Juntar (recomendado)', 'juntar', 'bg-terra text-white'], ['Substituir tudo pelo backup', 'substituir', 'btn-leve !text-red-700']]);
  if (!modo) return;
  const mapa = new Map(modo === 'juntar' ? pedidos.map(p => [p.id, p]) : []);
  const excluidos = lerExcluidos();
  let ignorados = 0;
  for (const p of novos) {
    if (modo === 'juntar' && !mapa.has(p.id) && excluidos.get(p.id) >= p.atualizado) { ignorados++; continue; }
    if (!mapa.has(p.id) || p.atualizado >= mapa.get(p.id).atualizado) mapa.set(p.id, p);
  }
  pedidos = [...mapa.values()];
  const ok = salvar(); render();
  if (!ok) return;
  for (const id of mapa.keys()) excluidos.delete(id);
  gravarExcluidos(excluidos);
  toast('Backup restaurado!' + (ignorados ? ` Pedidos já excluídos que não voltaram: ${ignorados}.` : ''));
};
