/* Formulário de novo pedido / edição */
'use strict';

const form = $('form'), modal = $('modal');
const F = n => form.elements.namedItem(n);

function atualizarForm() {
  const t = centavos(F('total').value), s = centavos(F('sinal').value);
  $('restante').textContent = isNaN(t) || isNaN(s) ? 'Valor inválido' : s > t ? 'Sinal maior que o total' : brl(t - s);
  $('blocoEndereco').classList.toggle('hidden', F('forma').value !== 'entrega');
}

F('telefone').addEventListener('input', e => {
  const el = e.target, fim = el.selectionStart === el.value.length;
  el.value = mascaraTel(el.value);
  if (fim) el.setSelectionRange(el.value.length, el.value.length);
});

let inicial = '';
const retrato = () => JSON.stringify([...new FormData(form)]);
function abrirForm(p) {
  editando = p ? p.id : null;
  form.reset();
  F('status').innerHTML = opcoesStatus(p ? p.status : 'orcamento');
  if (p) {
    for (const k of ['nome', 'telefone', 'data', 'hora', 'itens', 'obs', 'endereco', 'forma']) F(k).value = p[k];
    F('telefone').value = mascaraTel(p.telefone);
    F('total').value = valorCampo(p.total); F('sinal').value = valorCampo(p.sinal);
  } else F('data').value = hoje();
  $('tituloForm').textContent = p ? 'Editar pedido' : 'Novo pedido';
  $('btnExcluir').classList.toggle('hidden', !p);
  $('erro').classList.add('hidden');
  atualizarForm(); inicial = retrato();
  modal.showModal();
  form.querySelector('.overflow-y-auto').scrollTop = 0;
}

async function fecharForm() {
  if (retrato() !== inicial && !await perguntar('Descartar as alterações deste pedido?', [['Descartar', true, 'bg-red-700 text-white']])) return;
  modal.close();
}

form.addEventListener('input', atualizarForm);
// Não usa o envio nativo do formulário: pré-visualizações protegidas o bloqueiam.
function salvarPedido() {
  const v = n => F(n).value.trim();
  const total = centavos(v('total')), sinal = centavos(v('sinal'));
  const falha = (msg, campo) => { $('erro').textContent = msg; $('erro').classList.remove('hidden'); F(campo).focus(); };
  if (!v('nome')) return falha('Informe o nome do cliente.', 'nome');
  const num = numeroWa(v('telefone'));
  if (num.length < 10 || num.length > 15) return falha('Informe o telefone com DDD.', 'telefone');
  if (!v('data')) return falha('Informe a data da entrega.', 'data');
  if (!v('hora')) return falha('Informe a hora da entrega.', 'hora');
  if (!v('itens')) return falha('Descreva os itens do pedido.', 'itens');
  if (!v('total') || isNaN(total)) return falha('Informe o valor total. Ex: 150,00', 'total');
  if (isNaN(sinal)) return falha('Sinal inválido. Ex: 50,00', 'sinal');
  if (sinal > total) return falha('O sinal não pode ser maior que o total.', 'sinal');
  if (F('forma').value === 'entrega' && !v('endereco')) return falha('Informe o endereço de entrega.', 'endereco');
  const p = validar({
    id: editando || novoId(), nome: v('nome'), telefone: v('telefone'), data: v('data'), hora: v('hora').slice(0, 5),
    itens: v('itens'), obs: v('obs'), total, sinal, forma: F('forma').value, endereco: v('endereco'), status: v('status'), atualizado: Date.now()
  });
  if (!p) return falha('Confira a data e a hora.', 'data');
  const i = pedidos.findIndex(x => x.id === p.id);
  if (i < 0) pedidos.push(p); else pedidos[i] = p;
  const ok = salvar(); modal.close(); render(); if (ok) toast('Pedido salvo!');
}

$('btnSalvar').onclick = salvarPedido;
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); salvarPedido(); }
});

$('btnExcluir').onclick = async () => {
  if (!await perguntar('Excluir este pedido definitivamente?', [['Excluir pedido', true, 'bg-red-700 text-white']])) return;
  pedidos = pedidos.filter(p => p.id !== editando); salvar(); modal.close(); render();
};

$('btnFechar').onclick = fecharForm;

modal.addEventListener('cancel', e => { e.preventDefault(); fecharForm(); });
$('btnNovo').onclick = $('btnNovoTopo').onclick = () => abrirForm();
