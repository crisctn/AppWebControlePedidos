/* Eventos da lista, filtros e busca */
'use strict';

$('lista').addEventListener('toggle', e => {
  const li = e.target.closest('li.pedido'); if (li) abertos[e.target.open ? 'add' : 'delete'](li.dataset.id);
}, true);

// Aplica uma mudança no pedido e oferece desfazer.
function alterar(p, mudanca, msg) {
  const antes = Object.fromEntries(Object.keys(mudanca).map(k => [k, p[k]]));
  Object.assign(p, mudanca, { atualizado: novaVersao(p.atualizado) });
  const ok = salvar(); render();
  if (ok) toast(msg, () => {
    const atual = pedidos.find(x => x.id === p.id); // a lista pode ter sido recarregada
    if (!atual) return;
    Object.assign(atual, antes, { atualizado: novaVersao(atual.atualizado) });
    salvar(); render();
  });
}
const mudarStatus = (p, status) => alterar(p, { status }, `${p.nome}: ${STATUS[status][0]}`);
const doElemento = el => pedidos.find(x => x.id === el.closest('li.pedido').dataset.id);

$('lista').addEventListener('change', e => {
  if (e.target.dataset.acao === 'status') mudarStatus(doElemento(e.target), e.target.value);
});

$('lista').addEventListener('click', async e => {
  const b = e.target.closest('button[data-acao]'); if (!b) return;
  const p = doElemento(b);
  if (b.dataset.acao === 'editar') return abrirForm(p);
  if (b.dataset.acao === 'avancar') return mudarStatus(p, PROXIMO[p.status][0]);
  if (b.dataset.acao === 'desquitar') return alterar(p, { recebido: 0, dataRecebido: '' }, `${p.nome}: quitação desfeita`);
  if (!await perguntar(`Confirmar o recebimento de ${brl(resto(p))} de ${p.nome}?`, [['Sim, recebi', true, 'bg-terra text-white']])) return;
  const atual = pedidos.find(x => x.id === p.id); // pode ter mudado enquanto a pergunta estava aberta
  if (!atual || !resto(atual)) return render();
  alterar(atual, { recebido: atual.recebido + resto(atual), dataRecebido: hoje() }, `${atual.nome}: pedido quitado`);
});

$('rAtrasados').onclick = () => {
  filtro = 'todos'; $('busca').value = ''; render();
  document.querySelector('.dia.atraso')?.scrollIntoView({ block: 'center' });
};

$('abas').onclick = e => { const b = e.target.closest('.aba'); if (b) { filtro = b.dataset.f; render(); } };
document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => { filtro = b.dataset.ir; $('busca').value = ''; render(); });

$('busca').oninput = render;
