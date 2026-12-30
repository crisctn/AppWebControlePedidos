/* Cadastro de produtos: validação, cópia neste aparelho e tela de cadastro.
   Produto não é apagado: desativado, sai da escolha de novos pedidos, e os pedidos guardam a descrição e o preço do dia. */
'use strict';

// "descricao" é o nome do produto; "detalhes" é o que a tela chama de Descrição.
const MAX_PRODUTO = { descricao: 200, categoria: 60, tamanho: 40, detalhes: 500 };

// Normaliza um produto vindo do armazenamento, de um backup ou do servidor; null se inutilizável.
function validarProduto(p) {
  if (!p || typeof p !== 'object' || typeof p.id !== 'string' || !p.id) return null;
  const txt = campo => typeof p[campo] === 'string' ? p[campo].trim().slice(0, MAX_PRODUTO[campo]) : '';
  const descricao = txt('descricao');
  if (!descricao) return null;
  const n = v => Number.isFinite(v) && v >= 0 ? Math.round(v) : 0;
  return { id: p.id, descricao, categoria: txt('categoria'), tamanho: txt('tamanho'), detalhes: txt('detalhes'), preco: n(p.preco), ativo: p.ativo !== false, atualizado: n(p.atualizado) };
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
// Tamanhos do mesmo produto ficam do mais barato ao mais caro.
const porDescricao = (a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR') || a.preco - b.preco;
const produtosAtivos = () => produtos.filter(p => p.ativo).sort(porDescricao);
// Nome com o tamanho, como aparece no pedido e na mensagem ao cliente. "Unidade" não acrescenta nada à quantidade.
const nomeComTamanho = p => p.tamanho && semAcento(p.tamanho) !== 'unidade' ? `${p.descricao} ${p.tamanho}` : p.descricao;
const nomeCompleto = p => nomeComTamanho(p) + (p.detalhes ? ` - ${p.detalhes}` : '');
// Produtos disponíveis com o nome usado no pedido. A descrição só entra quando nome e tamanho se repetem.
function produtosParaPedido() {
  const ativos = produtosAtivos(), vezes = new Map();
  for (const p of ativos) { const n = semAcento(nomeComTamanho(p)); vezes.set(n, (vezes.get(n) || 0) + 1); }
  return ativos.map(p => ({ produto: p, nome: vezes.get(semAcento(nomeComTamanho(p))) > 1 ? nomeCompleto(p) : nomeComTamanho(p) }));
}
const produtoPorNome = nome => produtosParaPedido().find(p => semAcento(p.nome) === semAcento(nome));

/* Tela de produtos */
const telaProdutos = $('telaProdutos'), edicaoProduto = $('edicaoProduto'), formProduto = $('formProduto');
const FP = n => formProduto.elements.namedItem(n);
let produtoEditando = null, versaoProdutoAberta;

function linhaProduto(p) {
  return `<li><button type="button" class="produto${p.ativo ? '' : ' inativo'}" data-id="${esc(p.id)}">
    <span class="produto-texto"><span class="produto-nome">${esc(p.descricao)}</span>${p.tamanho ? ` <span class="produto-tamanho">${esc(p.tamanho)}</span>` : ''}
      ${p.detalhes ? `<span class="produto-detalhes">${esc(p.detalhes)}</span>` : ''}</span><span class="produto-preco">${brl(p.preco)}</span></button></li>`;
}
const categorias = lista => [...new Set(lista.map(p => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
function renderProdutos() {
  const q = semAcento($('buscaProdutos').value);
  const vis = produtos.filter(p => semAcento([p.descricao, p.tamanho, p.categoria, p.detalhes].join(' ')).includes(q)).sort(porDescricao);
  const ativos = vis.filter(p => p.ativo), inativos = vis.filter(p => !p.ativo);
  const grupos = categorias(ativos).map(c => [ativos.filter(p => p.categoria === c), c]);
  const semCategoria = ativos.filter(p => !p.categoria);
  $('listaProdutos').innerHTML = [...grupos, [semCategoria, grupos.length ? 'Sem categoria' : 'Disponíveis'], [inativos, 'Desativados']]
    .filter(([l]) => l.length)
    .map(([l, titulo]) => `<section class="grupo-produtos"><h3>${esc(titulo)} <small>${l.length}</small></h3><ul>${l.map(linhaProduto).join('')}</ul></section>`)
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
  for (const campo of Object.keys(MAX_PRODUTO)) FP(campo).value = p ? p[campo] : '';
  $('opcoesCategorias').replaceChildren(...categorias(produtos).map(c => new Option('', c)));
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
  const limpo = campo => FP(campo).value.trim().replace(/\s+/g, ' ');
  const descricao = limpo('descricao'), tamanho = limpo('tamanho'), detalhes = limpo('detalhes');
  // Diferença só de maiúscula ou acento não cria outra categoria.
  const categoria = categorias(produtos).find(c => semAcento(c) === semAcento(limpo('categoria'))) || limpo('categoria');
  const preco = centavos(FP('preco').value), ativo = FP('ativo').checked;
  const falha = (msg, campo) => {
    $('erroProduto').textContent = msg;
    $('erroProduto').classList.remove('hidden');
    FP(campo).setAttribute('aria-invalid', 'true'); FP(campo).focus();
  };
  if (!descricao) return falha('Informe o nome do produto.', 'descricao');
  // A escolha no pedido é pelo nome, então dois produtos disponíveis não podem ser iguais em tudo.
  const chave = semAcento(nomeCompleto({ descricao, tamanho, detalhes }));
  if (ativo && produtosAtivos().some(p => p.id !== produtoEditando && semAcento(nomeCompleto(p)) === chave))
    return falha('Já existe um produto disponível com esse nome, tamanho e descrição.', 'descricao');
  // Em branco é esquecimento; produto sem custo precisa do 0 digitado.
  if (!FP('preco').value.trim()) return falha('Informe o preço. Se for cortesia, digite 0.', 'preco');
  if (isNaN(preco)) return falha('Confira o preço. Ex: 50,00', 'preco');
  const atual = produtoPorId(produtoEditando);
  // Salvar por cima apagaria o que outro aparelho ou aba acabou de registrar.
  if (atual && atual.atualizado !== versaoProdutoAberta) return falha('Este produto mudou em outro aparelho ou aba. Cancele e abra de novo para ver a versão atual.', 'descricao');
  const p = { id: atual ? atual.id : novoId(), descricao, categoria, tamanho, detalhes, preco, ativo, atualizado: novaVersao(versaoProdutoAberta) };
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
