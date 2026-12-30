/* Exportar e restaurar backup (.json) */
'use strict';

$('btnExportar').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({app:'confeitaria', versao:2, exportadoEm:new Date().toISOString(), pedidos, produtos, clientes: clientes.filter(c => !c.excluido)}, null, 2)], {type:'application/json'}));
  const a = document.createElement('a'); a.href = url; a.download = `backup-pedidos-${hoje()}.json`;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  try { localStorage.setItem(CHAVE_BKP, hoje()); } catch {}
  render(); toast('Backup gerado. Confira a pasta Downloads.');
};
$('btnRestaurar').onclick = () => $('arquivo').click();
$('arquivo').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let novos, novosProdutos, novosClientes;
  try {
    const j = JSON.parse(await f.text());
    const arr = Array.isArray(j) ? j : j.pedidos;
    novos = arr.map(validar);
    // Backups anteriores aos cadastros não têm estas listas.
    novosProdutos = Array.isArray(j.produtos) ? j.produtos.map(validarProduto) : [];
    novosClientes = Array.isArray(j.clientes) ? j.clientes.map(validarCliente) : [];
    if ([...novos, ...novosProdutos, ...novosClientes].some(r => !r)) throw 0;
  } catch { return toast('Arquivo inválido. Nada foi alterado.'); }
  let modo = 'juntar';
  if (pedidos.length) modo = await perguntar(`O backup tem ${novos.length} pedido(s) e este aparelho tem ${pedidos.length}. Como restaurar?${sincronizacaoAtiva() ? ' O resultado vale para todos os aparelhos.' : ''}`,
    [['Juntar (recomendado)', 'juntar', 'bg-terra text-white'], ['Substituir tudo pelo backup', 'substituir', 'btn-leve !text-red-700']]);
  if (!modo) return;
  const mapa = new Map(modo === 'juntar' ? pedidos.map(p => [p.id, p]) : []);
  const excluidos = lerExcluidos();
  let ignorados = 0;
  for (const p of novos) {
    if (modo === 'juntar' && !mapa.has(p.id) && excluidos.get(p.id) >= p.atualizado) { ignorados++; continue; }
    if (!mapa.has(p.id) || p.atualizado >= mapa.get(p.id).atualizado) mapa.set(p.id, p);
  }
  // Com o banco compartilhado, substituir é uma alteração nova: precisa vencer o que os outros aparelhos têm.
  let removidos = [];
  if (modo === 'substituir' && sincronizacaoAtiva()) {
    const versoes = versoesLocais();
    for (const p of mapa.values()) p.atualizado = novaVersao(versoes.get(p.id));
    removidos = pedidos.filter(p => !mapa.has(p.id));
  }
  pedidos = [...mapa.values()];
  const ok = salvar(); render();
  if (!ok) return;
  // Produtos e clientes: em qualquer modo, o backup só acrescenta ou atualiza, valendo a versão mais recente.
  const juntar = (lista, vindos) => {
    for (const r of vindos) {
      const atual = lista.find(x => x.id === r.id);
      if (!atual) lista.push(r); else if (r.atualizado > atual.atualizado) Object.assign(atual, r);
    }
  };
  juntar(produtos, novosProdutos); juntar(clientes, novosClientes);
  if (novosProdutos.length) { salvarProdutos(); produtosMudaram(); }
  if (novosClientes.length) { salvarClientes(); clientesMudaram(); }
  for (const id of mapa.keys()) excluidos.delete(id);
  for (const p of removidos) excluidos.set(p.id, novaVersao(p.atualizado));
  gravarExcluidos(excluidos);
  toast('Backup restaurado!' + (ignorados ? ` Pedidos já excluídos que não voltaram: ${ignorados}.` : ''));
};
