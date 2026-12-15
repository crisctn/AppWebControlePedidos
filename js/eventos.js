/* Eventos da lista, filtros e busca */
'use strict';

$('lista').addEventListener('toggle', e => {
  const li = e.target.closest('li'); if (li) abertos[e.target.open ? 'add' : 'delete'](li.dataset.id);
}, true);

$('lista').addEventListener('change', e => {
  if (e.target.dataset.acao !== 'status') return;
  const p = pedidos.find(x => x.id === e.target.closest('li').dataset.id);
  p.status = e.target.value; p.atualizado = Date.now();
  const ok = salvar(); render(); if (ok) toast(`${p.nome}: ${STATUS[p.status][0]}`);
});

$('lista').addEventListener('click', async e => {
  const b = e.target.closest('button[data-acao]'); if (!b) return;
  const id = b.closest('li').dataset.id, p = pedidos.find(x => x.id === id);
  if (b.dataset.acao === 'editar') return abrirForm(p);
  if (!await perguntar(`Confirmar o recebimento de ${brl(resto(p))} de ${p.nome}?`, [['Sim, recebi', true, 'bg-terra text-white']])) return;
  p.sinal = p.total; p.atualizado = Date.now(); salvar(); render();
});

$('abas').onclick = e => { const b = e.target.closest('.aba'); if (b) { filtro = b.dataset.f; render(); } };
document.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => { filtro = b.dataset.ir; $('busca').value = ''; render(); });

$('busca').oninput = render;
