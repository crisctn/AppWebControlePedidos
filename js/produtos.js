/* Cadastro de produtos: validação, cópia neste aparelho e tela de cadastro.
   Produto não é apagado: desativado, sai da escolha de novos pedidos, e os pedidos guardam a descrição e o preço do dia. */
'use strict';

const MAX_DESCRICAO_PRODUTO = 200;

// Normaliza um produto vindo do armazenamento, de um backup ou do servidor; null se inutilizável.
function validarProduto(p) {
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id) return null;
  const descricao = typeof p.descricao === 'string' ? p.descricao.trim().slice(0, MAX_DESCRICAO_PRODUTO) : '';
  if (!descricao) return null;
  const n = v => Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  return { id: p.id, descricao, preco: n(p.preco), ativo: p.ativo !== false, atualizado: n(p.atualizado) };
}

function carregarProdutos() {
  try {
    const arr = JSON.parse(ler(CHAVE_PRODUTOS));
    return Array.isArray(arr) ? arr.map(validarProduto).filter(Boolean) : [];
  } catch { return []; }
}
let produtos = carregarProdutos();

function gravarProdutos() {
  try { localStorage.setItem(CHAVE_PRODUTOS, JSON.stringify(produtos)); return true; }
  catch { avisar('ATENÇÃO: não foi possível salvar os produtos no navegador.'); return false; }
}
function salvarProdutos() {
  const ok = gravarProdutos();
  if (ok) agendarSincronizacao();
  return ok;
}

const produtoPorId = id => produtos.find(p => p.id === id);
const porDescricao = (a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR');
const produtosAtivos = () => produtos.filter(p => p.ativo).sort(porDescricao);
// A escolha no pedido é pelo nome, então dois produtos disponíveis não podem ter o mesmo.
const produtoPorNome = nome => produtosAtivos().find(p => semAcento(p.descricao) === semAcento(nome));

/* Tela de produtos */
const telaProdutos = $('telaProdutos'), edicaoProduto = $('edicaoProduto'), formProduto = $('formProduto');
const FP = n => formProduto.elements.namedItem(n);
let produtoEditando = null, versaoProdutoAberta;

function linhaProduto(p) {
  return `<li><button type="button" class="produto${p.ativo ? '' : ' inativo'}" data-id="${esc(p.id)}">
    <span class="produto-nome">${esc(p.descricao)}</span><span class="produto-preco">${brl(p.preco)}</span></button></li>`;
}
function renderProdutos() {
  const q = semAcento($('buscaProdutos').value);
  const vis = produtos.filter(p => semAcento(p.descricao).includes(q)).sort(porDescricao);
  const ativos = vis.filter(p => p.ativo), inativos = vis.filter(p => !p.ativo);
  $('listaProdutos').innerHTML = [[ativos, 'Disponíveis'], [inativos, 'Desativados']]
    .filter(([l]) => l.length)
    .map(([l, titulo]) => `<section class="grupo-produtos"><h3>${titulo} <small>${l.length}</small></h3><ul>${l.map(linhaProduto).join('')}</ul></section>`)
    .join('');
  $('vazioProdutos').textContent = !produtos.length ? 'Nenhum produto ainda. Toque em “Novo produto” para cadastrar o primeiro.'
    : `Nada encontrado para “${$('buscaProdutos').value.trim()}”.`;
  $('vazioProdutos').classList.toggle('hidden', vis.length > 0);
}
// Atualiza o que mostra produtos depois de uma mudança aqui, em outra aba ou vinda do servidor.
function produtosMudaram() {
  if (telaProdutos.open) renderProdutos();
  atualizarProdutosDoForm();
}

function abrirProdutos() {
  $('buscaProdutos').value = '';
  renderProdutos();
  telaProdutos.showModal();
}

function abrirEdicaoProduto(p) {
  produtoEditando = p ? p.id : null;
  versaoProdutoAberta = p?.atualizado;
  formProduto.reset();
  FP('descricao').value = p ? p.descricao : '';
  FP('preco').value = p ? (p.preco ? valorCampo(p.preco) : '0,00') : '';
  FP('ativo').checked = p ? p.ativo : true;
  $('blocoAtivo').classList.toggle('hidden', !p);
  $('tituloProduto').textContent = p ? 'Editar produto' : 'Novo produto';
  formProduto.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  $('erroProduto').classList.add('hidden');
  edicaoProduto.showModal();
  FP('descricao').focus();
}

function salvarProduto() {
  const descricao = FP('descricao').value.trim().replace(/\s+/g, ' '), preco = centavos(FP('preco').value), ativo = FP('ativo').checked;
  const falha = (msg, campo) => {
    $('erroProduto').textContent = msg;
    $('erroProduto').classList.remove('hidden');
    FP(campo).setAttribute('aria-invalid', 'true'); FP(campo).focus();
  };
  if (!descricao) return falha('Informe a descrição do produto.', 'descricao');
  const mesmoNome = produtoPorNome(descricao);
  if (ativo && mesmoNome && mesmoNome.id !== produtoEditando) return falha('Já existe um produto disponível com essa descrição.', 'descricao');
  // Em branco é esquecimento; produto sem custo precisa do 0 digitado.
  if (!FP('preco').value.trim()) return falha('Informe o preço. Se for cortesia, digite 0.', 'preco');
  if (isNaN(preco)) return falha('Confira o preço. Ex: 50,00', 'preco');
  const atual = produtoPorId(produtoEditando);
  // Salvar por cima apagaria o que outro aparelho ou aba acabou de registrar.
  if (atual && atual.atualizado !== versaoProdutoAberta) return falha('Este produto mudou em outro aparelho ou aba. Cancele e abra de novo para ver a versão atual.', 'descricao');
  const p = { id: atual ? atual.id : novoId(), descricao, preco, ativo, atualizado: novaVersao(versaoProdutoAberta) };
  if (atual) Object.assign(atual, p); else produtos.push(p);
  const ok = salvarProdutos();
  edicaoProduto.close();
  produtosMudaram();
  if (ok) toast(atual ? 'Produto salvo!' : 'Produto cadastrado!');
}

$('btnProdutos').onclick = abrirProdutos;
$('btnFecharProdutos').onclick = () => telaProdutos.close();
$('buscaProdutos').oninput = renderProdutos;
$('btnNovoProduto').onclick = () => abrirEdicaoProduto();
$('listaProdutos').onclick = e => {
  const b = e.target.closest('button.produto');
  if (b) abrirEdicaoProduto(produtoPorId(b.dataset.id));
};
$('btnSalvarProduto').onclick = salvarProduto;
$('btnCancelarProduto').onclick = () => edicaoProduto.close();
formProduto.addEventListener('submit', e => { e.preventDefault(); salvarProduto(); });
formProduto.addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); $('erroProduto').classList.add('hidden'); });
