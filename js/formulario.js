/* Formulário de novo pedido / edição */
'use strict';

const form = $('form'), modal = $('modal');
const F = n => form.elements.namedItem(n);

function atualizarForm() {
  const t = calcularTotalItens();
  F('total').value = valorCampo(t);
  const s = centavos(F('sinal').value);
  $('restante').textContent = isNaN(t) || isNaN(s) ? 'Valor inválido' : s > t ? 'Sinal maior que o total' : brl(t - s);
  $('blocoDataSinal').classList.toggle('hidden', !(s > 0));
  $('blocoEndereco').classList.toggle('hidden', F('forma').value !== 'entrega');
}

function criarLinhaItem(item = {}) {
  const linha = document.createElement('div');
  linha.className = 'linha-item';
  linha.innerHTML = `
    <input name="item-descricao" class="campo item-descricao" aria-label="Descrição do pedido" placeholder="Ex: Bolo 2kg Ninho" autocomplete="off">
    <input name="item-quantidade" class="campo item-quantidade" type="number" min="1" step="1" inputmode="numeric" aria-label="Quantidade" placeholder="1">
    <input name="item-valor" class="campo item-valor" inputmode="decimal" aria-label="Valor unitário" placeholder="0,00">
    <button type="button" class="btn-item-adicionar" aria-label="Adicionar item"><i data-lucide="plus"></i></button>
    <button type="button" class="btn-item-remover" aria-label="Remover item"><i data-lucide="trash-2"></i></button>`;
  linha.querySelector('.item-descricao').value = item.descricao || '';
  linha.querySelector('.item-quantidade').value = item.quantidade || 1;
  linha.querySelector('.item-valor').value = item.valorUnitario ? valorCampo(item.valorUnitario) : '';
  linha.querySelector('.btn-item-remover').onclick = () => {
    if ($('linhasItens').children.length > 1) linha.remove();
    else {
      linha.querySelector('.item-descricao').value = '';
      linha.querySelector('.item-quantidade').value = '';
      linha.querySelector('.item-valor').value = '';
      F('total').value = '';
      F('sinal').value = '';
    }
    atualizarForm();
  };
  linha.querySelector('.btn-item-adicionar').onclick = () => {
    criarLinhaItem();
    atualizarForm();
    $('linhasItens').lastElementChild.querySelector('.item-descricao').focus();
  };
  $('linhasItens').append(linha);
  icones(linha);
}

function calcularTotalItens() {
  return [...$('linhasItens').querySelectorAll('.linha-item')].reduce((total, linha) => {
    const quantidade = Number(linha.querySelector('.item-quantidade').value);
    const unidade = centavos(linha.querySelector('.item-valor').value);
    return total + (Number.isInteger(quantidade) && quantidade > 0 && !isNaN(unidade) ? quantidade * unidade : 0);
  }, 0);
}

function itensDoFormulario() {
  return [...$('linhasItens').querySelectorAll('.linha-item')].map(linha => ({
    descricao: linha.querySelector('.item-descricao').value.trim(),
    quantidade: Number(linha.querySelector('.item-quantidade').value),
    valorUnitario: centavos(linha.querySelector('.item-valor').value)
  }));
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
  $('linhasItens').replaceChildren();
  F('status').innerHTML = opcoesStatus(p ? p.status : 'orcamento');
  if (p) {
    for (const k of ['nome', 'telefone', 'data', 'hora', 'obs', 'endereco', 'forma']) F(k).value = p[k];
    const itens = Array.isArray(p.itens) ? p.itens : [{ descricao: p.itens || '', quantidade: 1, valorUnitario: p.total }];
    itens.forEach(criarLinhaItem);
    F('telefone').value = mascaraTel(p.telefone);
    F('sinal').value = valorCampo(p.sinal);
    F('dataSinal').value = p.dataSinal || '';
  } else {
    criarLinhaItem();
    F('data').value = hoje();
  }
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
  const itens = itensDoFormulario();
  const total = calcularTotalItens(), sinal = centavos(v('sinal'));
  const falha = (msg, campo) => {
    $('erro').textContent = msg;
    $('erro').classList.remove('hidden');
    const alvo = campo === 'none' ? $('linhasItens').querySelector('.linha-item input') : F(campo);
    if (alvo) alvo.focus();
  };
  if (!v('nome')) return falha('Informe o nome do cliente.', 'nome');
  const num = numeroWa(v('telefone'));
  if (num.length < 10 || num.length > 15) return falha('Informe o telefone com DDD.', 'telefone');
  if (!v('data')) return falha('Informe a data da entrega.', 'data');
  if (!v('hora')) return falha('Informe a hora da entrega.', 'hora');
  if (!itens.length || itens.some(item => !item.descricao)) return falha('Descreva todos os itens do pedido.', 'none');
  if (itens.some(item => !Number.isInteger(item.quantidade) || item.quantidade < 1)) return falha('Informe uma quantidade válida.', 'none');
  if (itens.some(item => isNaN(item.valorUnitario) || item.valorUnitario < 0)) return falha('Informe o valor unitário de cada item.', 'none');
  if (isNaN(sinal)) return falha('Sinal inválido. Ex: 50,00', 'sinal');
  if (sinal > total) return falha('O sinal não pode ser maior que o total.', 'sinal');
  if (F('forma').value === 'entrega' && !v('endereco')) return falha('Informe o endereço de entrega.', 'endereco');
  const p = validar({
    id: editando || novoId(), nome: v('nome'), telefone: v('telefone'), data: v('data'), hora: v('hora').slice(0, 5),
    itens, obs: v('obs'), total, sinal, dataSinal: v('dataSinal'), forma: F('forma').value, endereco: v('endereco'), status: v('status'), atualizado: Date.now()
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
