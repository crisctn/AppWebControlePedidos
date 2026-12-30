/* Cadastro de clientes: validação, cópia neste aparelho e tela de cadastro.
   Cliente excluído continua na lista só como marcador, sem dados pessoais, para a exclusão chegar aos outros aparelhos. */
'use strict';

const MAX_CLIENTE = { nome: 120, telefone: 20, obs: 500 };

// Normaliza um cliente vindo do armazenamento, de um backup ou do servidor; null se inutilizável.
function validarCliente(c) {
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || !c.id) return null;
  const excluido = c.excluido === true;
  const txt = campo => !excluido && typeof c[campo] === 'string' ? c[campo].trim().slice(0, MAX_CLIENTE[campo]) : '';
  const nome = txt('nome'), telefone = txt('telefone');
  if (!excluido && (!nome || !telefone)) return null;
  return { id: c.id, nome, telefone, obs: txt('obs'), excluido,
    atualizado: Number.isFinite(c.atualizado) && c.atualizado >= 0 ? Math.round(c.atualizado) : 0 };
}

function carregarClientes() {
  try {
    const arr = JSON.parse(ler(CHAVE_CLIENTES));
    return Array.isArray(arr) ? arr.map(validarCliente).filter(Boolean) : [];
  } catch { return []; }
}
let clientes = carregarClientes();

function gravarClientes() {
  try { localStorage.setItem(CHAVE_CLIENTES, JSON.stringify(clientes)); return true; }
  catch { avisar('ATENÇÃO: não foi possível salvar os clientes no navegador.'); return false; }
}
function salvarClientes() {
  const ok = gravarClientes();
  if (ok) agendarSincronizacao();
  return ok;
}

const clientePorId = id => clientes.find(c => c.id === id);
const clientesAtuais = () => clientes.filter(c => !c.excluido).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));

// Clientes com o nome usado na busca do pedido. O telefone só entra quando dois clientes têm o mesmo nome.
function clientesParaPedido() {
  const atuais = clientesAtuais(), vezes = new Map();
  for (const c of atuais) { const n = semAcento(c.nome); vezes.set(n, (vezes.get(n) || 0) + 1); }
  return atuais.map(c => ({ cliente: c, nome: vezes.get(semAcento(c.nome)) > 1 ? `${c.nome} - ${c.telefone}` : c.nome }));
}
const clientePorNome = nome => clientesParaPedido().find(c => semAcento(c.nome) === semAcento(nome))?.cliente;
const clientePorContato = (nome, telefone) => clientesAtuais().find(c => semAcento(c.nome) === semAcento(nome) && numeroWa(c.telefone) === numeroWa(telefone));

/* Tela de clientes */
const telaClientes = $('telaClientes'), edicaoCliente = $('edicaoCliente'), formCliente = $('formCliente');
const FC = n => formCliente.elements.namedItem(n);
let clienteEditando = null, versaoClienteAberta, aoSalvarCliente;

function linhaCliente(c) {
  return `<li><button type="button" class="produto" data-id="${esc(c.id)}">
    <span class="produto-texto"><span class="produto-nome">${esc(c.nome)}</span>
      <span class="cliente-telefone">${esc(c.telefone)}</span>
      ${c.obs ? `<span class="produto-detalhes">${esc(c.obs)}</span>` : ''}</span></button></li>`;
}
function renderClientes() {
  const todos = clientesAtuais(), busca = $('buscaClientes').value;
  const vis = todos.filter(c => combinaBusca(c, busca));
  $('listaClientes').innerHTML = vis.length
    ? `<section class="grupo-produtos"><h3>Cadastrados <small>${vis.length}</small></h3><ul>${vis.map(linhaCliente).join('')}</ul></section>` : '';
  $('vazioClientes').textContent = !todos.length ? 'Nenhum cliente ainda. Toque em “Novo cliente” para cadastrar o primeiro.'
    : `Nada encontrado para “${busca.trim()}”.`;
  $('vazioClientes').classList.toggle('hidden', vis.length > 0);
}
// Atualiza a tela depois de uma mudança aqui, em outra aba ou vinda do servidor.
function clientesMudaram() {
  if (telaClientes.open) renderClientes();
  atualizarClientesDoForm();
}

function abrirClientes() {
  $('buscaClientes').value = '';
  renderClientes();
  telaClientes.showModal();
}

// "inicial" preenche um cliente novo; "aoSalvar" recebe o cliente gravado.
function abrirEdicaoCliente(c, inicial = {}, aoSalvar) {
  aoSalvarCliente = aoSalvar;
  clienteEditando = c ? c.id : null;
  versaoClienteAberta = c?.atualizado;
  formCliente.reset();
  for (const campo of Object.keys(MAX_CLIENTE)) FC(campo).value = c ? c[campo] : inicial[campo] || '';
  $('tituloCliente').textContent = c ? 'Editar cliente' : 'Novo cliente';
  $('btnExcluirCliente').classList.toggle('hidden', !c);
  formCliente.querySelectorAll('[aria-invalid]').forEach(el => el.removeAttribute('aria-invalid'));
  $('erroCliente').classList.add('hidden');
  edicaoCliente.showModal();
  FC('nome').focus();
}

function falhaCliente(msg, campo) {
  $('erroCliente').textContent = msg;
  $('erroCliente').classList.remove('hidden');
  if (campo) { FC(campo).setAttribute('aria-invalid', 'true'); FC(campo).focus(); }
}
// Gravar por cima apagaria o que outro aparelho ou aba acabou de registrar.
function clienteMudouFora() {
  if (!clienteEditando || clientePorId(clienteEditando)?.atualizado === versaoClienteAberta) return false;
  falhaCliente('Este cliente mudou em outro aparelho ou aba. Cancele e abra de novo para ver a versão atual.');
  return true;
}

function salvarCliente() {
  const nome = FC('nome').value.trim().replace(/\s+/g, ' '), telefone = FC('telefone').value.trim(), obs = FC('obs').value.trim();
  if (!nome) return falhaCliente('Informe o nome do cliente.', 'nome');
  const num = numeroWa(telefone);
  if (num.length < 10 || num.length > 15) return falhaCliente('Informe o telefone com DDD.', 'telefone');
  if (clientesAtuais().some(c => c.id !== clienteEditando && semAcento(c.nome) === semAcento(nome) && numeroWa(c.telefone) === num))
    return falhaCliente('Já existe um cliente com esse nome e telefone.', 'nome');
  if (clienteMudouFora()) return;
  const atual = clientePorId(clienteEditando);
  const c = { id: atual ? atual.id : novoId(), nome, telefone, obs, excluido: false, atualizado: novaVersao(versaoClienteAberta) };
  if (atual) Object.assign(atual, c); else clientes.push(c);
  const ok = salvarClientes();
  edicaoCliente.close();
  aoSalvarCliente?.(c);
  clientesMudaram();
  if (ok) toast(atual ? 'Cliente salvo!' : 'Cliente cadastrado!');
}

async function excluirCliente() {
  if (!await perguntar('Excluir este cliente do cadastro? Os pedidos dele não mudam.', [['Excluir cliente', true, 'bg-red-700 text-white']])) return;
  if (clienteMudouFora()) return;
  const c = clientePorId(clienteEditando);
  Object.assign(c, { nome: '', telefone: '', obs: '', excluido: true, atualizado: novaVersao(c.atualizado) });
  const ok = salvarClientes();
  edicaoCliente.close();
  clientesMudaram();
  if (ok) toast('Cliente excluído.');
}

$('btnClientes').onclick = abrirClientes;
$('btnFecharClientes').onclick = () => telaClientes.close();
$('buscaClientes').oninput = renderClientes;
$('btnNovoCliente').onclick = () => abrirEdicaoCliente();
$('listaClientes').onclick = e => {
  const b = e.target.closest('button.produto');
  if (b) abrirEdicaoCliente(clientePorId(b.dataset.id));
};
$('btnSalvarCliente').onclick = salvarCliente;
$('btnExcluirCliente').onclick = excluirCliente;
$('btnCancelarCliente').onclick = () => edicaoCliente.close();
aplicarMascaraTel(FC('telefone'));
formCliente.addEventListener('submit', e => e.preventDefault());
formCliente.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); salvarCliente(); }
});
formCliente.addEventListener('input', e => { e.target.removeAttribute('aria-invalid'); $('erroCliente').classList.add('hidden'); });
