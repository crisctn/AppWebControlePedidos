/* Formulário de novo pedido / edição */
'use strict';

const form = $('form'), modal = $('modal');
const F = n => form.elements.namedItem(n);

// Valor já recebido na quitação do pedido em edição; não é alterado pelo formulário.
function recebidoAtual() {
  const { recebido = 0, dataRecebido = '' } = pedidos.find(p => p.id === editando) || {};
  return { recebido, dataRecebido };
}

function atualizarForm() {
  const linhas = [...$('linhasItens').children];
  for (const linha of linhas) {
    const q = Number(linha.querySelector('.item-quantidade').value), v = centavos(linha.querySelector('.item-valor').value);
    linha.querySelector('.subtotal').textContent = q > 0 && v >= 0 ? brl(q * v) : '–';
    linha.querySelector('.btn-item-remover').disabled = linhas.length === 1;
  }
  const t = calcularTotalItens();
  $('totalTexto').textContent = brl(t);
  const s = centavos(F('sinal').value);
  $('restante').textContent = isNaN(s) ? 'Valor inválido' : s > t ? 'Sinal maior que o total' : brl(resto({ total: t, sinal: s, recebido: recebidoAtual().recebido }));
  $('blocoDataSinal').classList.toggle('hidden', !(s > 0));
  $('blocoEndereco').classList.toggle('hidden', F('forma').value !== 'entrega');
  mostrarClienteDoForm();
}

let numeroDaLinha = 0;
function criarLinhaItem(item = {}) {
  const linha = document.createElement('div');
  linha.className = 'linha-item';
  // O item como já estava salvo continua valendo, mesmo que o produto tenha mudado ou saído do cadastro.
  linha.dataset.original = item.descricao || '';
  linha.dataset.originalId = item.produtoId || '';
  linha.dataset.produtoId = item.produtoId || '';
  linha.dataset.valorOriginal = item.valorUnitario ?? '';
  // Categoria pedida pela pessoa; com um produto escolhido, o campo mostra a categoria dele.
  linha.dataset.categoria = '';
  const lista = `opcoesProdutos${++numeroDaLinha}`;
  linha.innerHTML = `
    <label class="item-produto bloco-categoria">Categoria<select class="campo item-categoria"></select></label>
    <label class="item-produto">Produto<input name="item-descricao" class="campo item-descricao" list="${lista}" placeholder="Busque no cadastro" autocomplete="off" enterkeyhint="next"></label>
    <datalist id="${lista}"></datalist>
    <label>Quantidade<input name="item-quantidade" class="campo item-quantidade" type="number" min="1" step="1" inputmode="numeric"></label>
    <label>Valor unitário<input name="item-valor" class="campo item-valor" inputmode="decimal" placeholder="0,00"></label>
    <button type="button" class="btn-item-remover" aria-label="Remover item"><i data-lucide="trash-2"></i></button>
    <p>Subtotal <output class="subtotal">–</output></p>`;
  linha.querySelector('.item-descricao').value = item.descricao || '';
  linha.querySelector('.item-quantidade').value = item.quantidade || 1;
  linha.querySelector('.item-valor').value = item.valorUnitario === 0 ? '0,00' : valorCampo(item.valorUnitario);
  linha.querySelector('.btn-item-remover').onclick = () => { linha.remove(); atualizarForm(); };
  linha.querySelector('.item-categoria').onchange = () => escolherCategoria(linha);
  linha.querySelector('.item-descricao').addEventListener('input', () => escolherProduto(linha));
  linha.querySelector('.item-descricao').addEventListener('change', e => {
    // Ao sair do campo, mostra o nome exatamente como está no cadastro.
    const item = itemDaLinha(linha);
    if (item) e.target.value = item.descricao;
  });
  atualizarProdutosDaLinha(linha);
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

// Produto escolhido na linha: o do cadastro com esse nome, ou o item que o pedido já tinha. null se não houver.
function itemDaLinha(linha) {
  const nome = linha.querySelector('.item-descricao').value.trim(), { original, originalId } = linha.dataset;
  if (original && nome === original) return { produtoId: originalId, descricao: original };
  const p = produtoPorNome(nome);
  return p ? { produtoId: p.produto.id, descricao: p.nome } : null;
}

// Ao escolher outro produto, o valor unitário passa a ser o preço do cadastro; depois pode ser mudado só neste pedido.
// Voltar ao item que o pedido já tinha traz de volta o valor dele.
function escolherProduto(linha) {
  const item = itemDaLinha(linha), id = item ? item.produtoId : '';
  if (id === linha.dataset.produtoId) return;
  linha.dataset.produtoId = id;
  mostrarCategoria(linha);
  if (!item) return;
  const voltou = item.descricao === linha.dataset.original, p = !voltou && produtoPorId(id);
  const valor = voltou ? Number(linha.dataset.valorOriginal) : p && p.preco;
  if (voltou || p) linha.querySelector('.item-valor').value = valor ? valorCampo(valor) : '0,00';
}

// Um valor com espaço na frente nunca coincide com uma categoria do cadastro.
const SEM_CATEGORIA = ' sem';
const categoriaDoProduto = p => p.categoria || SEM_CATEGORIA;

function atualizarProdutosDaLinha(linha) {
  const ativos = produtosAtivos(), existentes = categorias(ativos);
  linha.querySelector('.item-categoria').replaceChildren(
    new Option('Todas as categorias', ''),
    ...existentes.map(c => new Option(c, c)),
    ...(ativos.some(p => !p.categoria) ? [new Option('Sem categoria', SEM_CATEGORIA)] : []));
  linha.querySelector('.bloco-categoria').classList.toggle('hidden', !existentes.length);
  mostrarCategoria(linha);
}

// Mostra a categoria do produto escolhido ou, sem produto, a que a pessoa pediu.
function mostrarCategoria(linha) {
  const campo = linha.querySelector('.item-categoria'), p = produtoPorId(linha.dataset.produtoId);
  campo.value = p ? categoriaDoProduto(p) : linha.dataset.categoria;
  // A categoria pode ter saído do cadastro.
  if (campo.selectedIndex < 0) campo.value = '';
  filtrarProdutos(linha);
}

function filtrarProdutos(linha) {
  const categoria = linha.querySelector('.item-categoria').value;
  linha.querySelector('datalist').replaceChildren(...produtosParaPedido()
    .filter(p => !categoria || categoriaDoProduto(p.produto) === categoria)
    .map(p => new Option(brl(p.produto.preco), p.nome)));
}

// Trocar a categoria limpa o produto que não é dela, junto com o valor que veio dele.
function escolherCategoria(linha) {
  const categoria = linha.dataset.categoria = linha.querySelector('.item-categoria').value;
  const nome = linha.querySelector('.item-descricao'), p = produtoPorId(linha.dataset.produtoId);
  if (categoria && nome.value && (!p || categoriaDoProduto(p) !== categoria)) {
    nome.value = linha.querySelector('.item-valor').value = linha.dataset.produtoId = '';
  }
  filtrarProdutos(linha);
  atualizarForm();
}

function itensDoFormulario() {
  return [...$('linhasItens').querySelectorAll('.linha-item')].map(linha => {
    const { produtoId, descricao } = itemDaLinha(linha) || {};
    return {
      ...(produtoId && { produtoId }),
      descricao: descricao || '',
      quantidade: Number(linha.querySelector('.item-quantidade').value),
      valorUnitario: centavos(linha.querySelector('.item-valor').value)
    };
  });
}

// Categorias e produtos de cada item e aviso de cadastro vazio; chamada ao abrir o formulário e quando os produtos mudam.
function atualizarProdutosDoForm() {
  for (const linha of $('linhasItens').children) atualizarProdutosDaLinha(linha);
  $('semProdutos').classList.toggle('hidden', produtosAtivos().length > 0);
}

/* Cliente do pedido: escolher no cadastro preenche o telefone. O pedido guarda a própria cópia do nome e do telefone. */
// Cliente que preencheu o telefone, e o que estava no campo antes dele.
let clienteEscolhido = null;

function preencherCliente(c) {
  const tel = F('telefone');
  const antes = clienteEscolhido && tel.value === clienteEscolhido.telefone ? clienteEscolhido.antes : tel.value;
  tel.value = mascaraTel(c.telefone);
  tel.removeAttribute('aria-invalid');
  clienteEscolhido = { id: c.id, telefone: tel.value, antes };
}

function escolherCliente() {
  const campo = F('nome'), c = clientePorNome(campo.value);
  if (c) {
    if (c.id !== clienteEscolhido?.id) preencherCliente(c);
    // Entre clientes de mesmo nome, a opção traz também o telefone; no campo fica só o nome.
    if (semAcento(campo.value) !== semAcento(c.nome)) campo.value = c.nome;
  } else if (clienteEscolhido) {
    // O nome continuou a ser digitado e virou outro: o telefone daquele cliente não vale mais.
    if (F('telefone').value === clienteEscolhido.telefone) F('telefone').value = clienteEscolhido.antes;
    clienteEscolhido = null;
  }
}

function mostrarClienteDoForm() {
  const nome = F('nome').value, c = clientePorContato(nome, F('telefone').value);
  $('obsCliente').textContent = c?.obs ? `Observação do cadastro: ${c.obs}` : '';
  $('obsCliente').classList.toggle('hidden', !c?.obs);
  $('blocoCadastrarCliente').classList.toggle('hidden', !nome.trim() || !!c);
}

// Lista do campo de nome; chamada ao abrir o formulário e quando os clientes mudam.
function atualizarClientesDoForm() {
  $('opcoesClientes').replaceChildren(...clientesParaPedido().map(c => new Option(c.cliente.telefone, c.nome)));
  mostrarClienteDoForm();
}

F('nome').addEventListener('input', escolherCliente);
F('nome').addEventListener('change', e => {
  // Ao sair do campo, mostra o nome exatamente como está no cadastro.
  const c = clientePorNome(e.target.value);
  if (c) e.target.value = c.nome;
});
$('btnCadastrarCliente').onclick = () => abrirEdicaoCliente(null, { nome: F('nome').value.trim(), telefone: F('telefone').value.trim() }, c => {
  F('nome').value = c.nome;
  preencherCliente(c);
});

aplicarMascaraTel(F('telefone'));

let inicial = '', versaoAberta;
const retrato = () => JSON.stringify([...new FormData(form)]);
function abrirForm(p) {
  editando = p ? p.id : null;
  versaoAberta = p?.atualizado;
  form.reset();
  clienteEscolhido = null;
  $('linhasItens').replaceChildren();
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  F('status').innerHTML = opcoesStatus(p ? p.status : 'orcamento');
  if (p) {
    for (const k of ['nome', 'telefone', 'data', 'hora', 'obs', 'endereco', 'forma']) F(k).value = p[k];
    const itens = Array.isArray(p.itens) ? p.itens : [{ descricao: p.itens || '', quantidade: 1, valorUnitario: p.total }];
    itens.forEach(item => criarLinhaItem(item));
    F('telefone').value = mascaraTel(p.telefone);
    F('sinal').value = valorCampo(p.sinal);
    F('dataSinal').value = p.dataSinal || '';
  } else {
    criarLinhaItem();
    F('data').value = hoje();
  }
  atualizarProdutosDoForm(); atualizarClientesDoForm();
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

form.addEventListener('input', e => {
  e.target.removeAttribute('aria-invalid');
  $('erro').classList.add('hidden');
  atualizarForm();
});

$('btnAddItem').onclick = () => {
  criarLinhaItem();
  atualizarForm();
  $('linhasItens').lastElementChild.querySelector('.bloco-categoria:not(.hidden) .item-categoria, .item-descricao').focus();
};
form.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => {
  F('data').value = b.dataset.dia === '1' ? amanha() : hoje();
  F('data').removeAttribute('aria-invalid');
});
const preencherSinal = fracao => {
  F('sinal').value = valorCampo(Math.round(calcularTotalItens() * fracao));
  F('sinal').removeAttribute('aria-invalid');
  $('erro').classList.add('hidden');
  atualizarForm();
};
$('btnMetade').onclick = () => preencherSinal(.5);
$('btnTudo').onclick = () => preencherSinal(1);
// Não usa o envio nativo do formulário: pré-visualizações protegidas o bloqueiam.
function salvarPedido() {
  const v = n => F(n).value.trim();
  const itens = itensDoFormulario();
  const total = calcularTotalItens(), sinal = centavos(v('sinal'));
  const linhas = [...$('linhasItens').children];
  form.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  const falha = (msg, alvo) => {
    $('erro').textContent = msg;
    $('erro').classList.remove('hidden');
    const el = typeof alvo === 'string' ? F(alvo) : alvo;
    if (el) { el.setAttribute('aria-invalid', 'true'); el.focus(); }
  };
  if (!v('nome')) return falha('Informe o nome do cliente.', 'nome');
  const num = numeroWa(v('telefone'));
  if (num.length < 10 || num.length > 15) return falha('Informe o telefone com DDD.', 'telefone');
  if (!v('data')) return falha('Informe a data da entrega.', 'data');
  if (!v('hora')) return falha('Informe a hora da entrega.', 'hora');
  for (const [i, item] of itens.entries()) {
    const campo = c => linhas[i].querySelector(c);
    if (!campo('.item-descricao').value.trim()) return falha(`Escolha o produto do item ${i + 1}.`, campo('.item-descricao'));
    if (!item.descricao) return falha(`O item ${i + 1} não está no cadastro de produtos. Escolha um da lista ou cadastre o produto.`, campo('.item-descricao'));
    if (!Number.isInteger(item.quantidade) || item.quantidade < 1) return falha(`Informe a quantidade do item ${i + 1}.`, campo('.item-quantidade'));
    // Em branco é esquecimento; item sem custo precisa do 0 digitado.
    if (!campo('.item-valor').value.trim()) return falha(`Informe o valor do item ${i + 1}. Se for cortesia, digite 0.`, campo('.item-valor'));
    if (isNaN(item.valorUnitario)) return falha(`Confira o valor do item ${i + 1}. Ex: 50,00`, campo('.item-valor'));
  }
  if (isNaN(sinal)) return falha('Sinal inválido. Ex: 50,00', 'sinal');
  if (sinal > total) return falha('O sinal não pode ser maior que o total.', 'sinal');
  if (F('forma').value === 'entrega' && !v('endereco')) return falha('Informe o endereço de entrega.', 'endereco');
  // Salvar por cima apagaria o que outro aparelho ou aba acabou de registrar.
  if (editando && pedidos.find(x => x.id === editando)?.atualizado !== versaoAberta)
    return falha('Este pedido mudou em outro aparelho ou aba. Feche e abra de novo para ver a versão atual.');
  const p = validar({
    id: editando || novoId(), nome: v('nome'), telefone: v('telefone'), data: v('data'), hora: v('hora').slice(0, 5),
    itens, obs: v('obs'), total, sinal, dataSinal: v('dataSinal'), ...recebidoAtual(), forma: F('forma').value, endereco: v('endereco'), status: v('status'),
    atualizado: novaVersao(versaoAberta)
  });
  if (!p) return falha('Confira a data e a hora.', 'data');
  const i = pedidos.findIndex(x => x.id === p.id);
  if (i < 0) pedidos.push(p); else pedidos[i] = p;
  const ok = salvar(); modal.close(); render(); if (ok) toast('Pedido salvo!');
}

$('btnSalvar').onclick = salvarPedido;
form.addEventListener('submit', e => e.preventDefault());
form.addEventListener('keydown', e => {
  // No campo de produto, o Enter escolhe a sugestão da lista.
  if (e.key === 'Enter' && e.target.matches('input:not([list])')) { e.preventDefault(); salvarPedido(); }
});

$('btnExcluir').onclick = async () => {
  if (!await perguntar('Excluir este pedido definitivamente?', [['Excluir pedido', true, 'bg-red-700 text-white']])) return;
  const excluido = pedidos.find(p => p.id === editando);
  pedidos = pedidos.filter(p => p.id !== editando);
  const ok = salvar(); modal.close(); render();
  if (ok && excluido) gravarExcluidos(lerExcluidos().set(excluido.id, novaVersao(excluido.atualizado)));
  if (ok && excluido) toast('Pedido excluído', () => {
    const excluidos = lerExcluidos();
    // Mais recente que a exclusão, para o pedido voltar também nos outros aparelhos.
    excluido.atualizado = novaVersao(excluidos.get(excluido.id));
    excluidos.delete(excluido.id); gravarExcluidos(excluidos);
    if (!pedidos.some(p => p.id === excluido.id)) pedidos.push(excluido);
    salvar(); render();
  });
};

$('btnFechar').onclick = fecharForm;
document.querySelectorAll('[data-abrir-produtos]').forEach(b => b.onclick = abrirProdutos);

modal.addEventListener('cancel', e => { e.preventDefault(); fecharForm(); });
$('btnNovo').onclick = $('btnNovoTopo').onclick = () => abrirForm();
