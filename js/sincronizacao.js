/* Sincronização com o banco SQLite do servidor (pasta servidor/).
   O aparelho trabalha sempre na cópia local, com ou sem internet, e troca as diferenças quando há conexão.
   Sem servidor (arquivo aberto com duplo clique ou GitHub Pages), o app segue só com a cópia local. */
'use strict';

const LOTE_SINC = 50, INTERVALO_SINC = 60000, ESPERA_SINC = 1000, TRAVA_SINC = 'confeitaria.sincronizacao';
const TEXTO_SINC = { sincronizando: 'Sincronizando…', ok: 'Sincronizado', offline: 'Sem conexão', entrar: 'Entrar', erro: 'Falha ao sincronizar' };

class ErroServidor extends Error {
  constructor(status, mensagem) { super(mensagem); this.status = status; }
}

const sincronizacaoAtiva = () => ler(CHAVE_SERVIDOR) === '1';
let situacao = 'offline', timerSinc;
// Versões que o servidor não aceitou ({ id: versão }); só são reenviadas se o pedido mudar. Cada cadastro tem as suas.
const recusados = new Map();
const totalRecusados = () => CADASTROS.reduce((n, c) => n + c.recusados.size, recusados.size);

/* Estado: última revisão recebida e a versão de cada registro que o servidor já conhece (pedidos, produtos e clientes têm o seu). */
function lerEstadoSinc(chave = CHAVE_SINC) {
  try {
    const { revisao, versoes } = JSON.parse(ler(chave));
    if (Number.isSafeInteger(revisao)) return { revisao, versoes: new Map(Object.entries(versoes)) };
  } catch {}
  return { revisao: 0, versoes: new Map() };
}
function gravarEstadoSinc({ revisao, versoes }, chave = CHAVE_SINC) {
  localStorage.setItem(chave, JSON.stringify({ revisao, versoes: Object.fromEntries(versoes) }));
}

// Versão de cada registro deste aparelho: a do pedido ou, se foi excluído, o momento da exclusão.
function versoesLocais() {
  const versoes = lerExcluidos();
  for (const p of pedidos) versoes.set(p.id, p.atualizado);
  return versoes;
}

function alteracoesPendentes({ versoes }) {
  const porId = new Map(pedidos.map(p => [p.id, p]));
  return [...versoesLocais()]
    .filter(([id, versao]) => versoes.get(id) !== versao && recusados.get(id) !== versao)
    .map(([id, atualizado]) => porId.get(id) || { id, atualizado, excluido: true });
}

async function chamarServidor(rota, corpo) {
  const r = await fetch('api/' + rota, corpo && {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo)
  });
  const dados = await r.json().catch(() => null);
  if (!r.ok || !dados) throw new ErroServidor(r.status, dados?.erro || 'O servidor não respondeu como esperado.');
  return dados;
}

// Incorpora o que veio do servidor, preservando o que foi alterado aqui enquanto a troca acontecia.
function aplicarRemotos(remotos, enviadas, estado) {
  const locais = versoesLocais(), excluidos = lerExcluidos();
  for (const remoto of remotos) {
    const { id } = remoto, local = locais.get(id);
    if (local !== undefined && local !== estado.versoes.get(id) && local !== enviadas.get(id)) continue;
    if (remoto.excluido) {
      pedidos = pedidos.filter(p => p.id !== id);
      excluidos.set(id, remoto.atualizado);
    } else {
      const p = validar(remoto);
      if (!p) continue;
      const atual = pedidos.find(x => x.id === id);
      // Altera o mesmo objeto: uma ação em andamento na tela pode estar usando-o.
      if (atual) Object.assign(atual, p); else pedidos.push(p);
      excluidos.delete(id);
    }
    estado.versoes.set(id, remoto.atualizado);
  }
  gravarExcluidos(excluidos);
  if (!gravarPedidos()) throw new Error('Não foi possível salvar neste aparelho.');
}

/* Produtos e clientes: nenhum registro sai da lista (produto é desativado, cliente vira marcador), então basta comparar versões. */
const CADASTROS = [
  { campo: 'produtos', chave: CHAVE_SINC_PRODUTOS, lista: () => produtos, validar: validarProduto, gravar: gravarProdutos, recusados: new Map(), nome: 'produto(s)' },
  { campo: 'clientes', chave: CHAVE_SINC_CLIENTES, lista: () => clientes, validar: validarCliente, gravar: gravarClientes, recusados: new Map(), nome: 'cliente(s)' }
];
const [CADASTRO_PRODUTOS, CADASTRO_CLIENTES] = CADASTROS;
const registroPorId = (cadastro, id) => cadastro.lista().find(r => r.id === id);

function cadastroPendente(cadastro, { versoes } = lerEstadoSinc(cadastro.chave)) {
  return cadastro.lista().filter(r => versoes.get(r.id) !== r.atualizado && cadastro.recusados.get(r.id) !== r.atualizado);
}

function aplicarCadastroRemoto(cadastro, remotos, enviadas, estado) {
  for (const remoto of remotos) {
    const r = cadastro.validar(remoto);
    if (!r) continue;
    const atual = registroPorId(cadastro, r.id);
    if (atual && atual.atualizado !== estado.versoes.get(r.id) && atual.atualizado !== enviadas.get(r.id)) continue;
    if (atual) Object.assign(atual, r); else cadastro.lista().push(r);
    estado.versoes.set(r.id, r.atualizado);
  }
  if (!cadastro.gravar()) throw new Error('Não foi possível salvar neste aparelho.');
}

async function trocarCadastro(cadastro) {
  let estado = lerEstadoSinc(cadastro.chave), continuar = true;
  if ([...estado.versoes.keys()].some(id => !registroPorId(cadastro, id))) estado = { revisao: 0, versoes: new Map() };
  while (continuar) {
    const envio = cadastroPendente(cadastro, estado).slice(0, LOTE_SINC);
    const enviadas = new Map(envio.map(r => [r.id, r.atualizado]));
    const r = await chamarServidor(`${cadastro.campo}/sincronizar`, { desde: estado.revisao, alteracoes: envio });
    if (r.reiniciar) { estado = { revisao: 0, versoes: new Map() }; continue; }
    aplicarCadastroRemoto(cadastro, r[cadastro.campo], enviadas, estado);
    for (const id of r.recusados) cadastro.recusados.set(id, enviadas.get(id));
    estado.revisao = r.revisao;
    gravarEstadoSinc(estado, cadastro.chave);
    continuar = r.mais || cadastroPendente(cadastro, estado).length > 0;
  }
}

const totalPendentes = () => alteracoesPendentes(lerEstadoSinc()).length + CADASTROS.reduce((n, c) => n + cadastroPendente(c).length, 0);

// Produtos primeiro, para a tela de pedido já ter o cadastro.
async function trocarDiferencas() {
  await trocarCadastro(CADASTRO_PRODUTOS);
  let estado = lerEstadoSinc(), continuar = true;
  // Pedido que sumiu sem ter sido excluído (dados danificados ou apagados): baixa tudo de novo.
  const locais = versoesLocais();
  if ([...estado.versoes.keys()].some(id => !locais.has(id))) estado = { revisao: 0, versoes: new Map() };
  while (continuar) {
    const envio = alteracoesPendentes(estado).slice(0, LOTE_SINC);
    const enviadas = new Map(envio.map(a => [a.id, a.atualizado]));
    const r = await chamarServidor('sincronizar', { desde: estado.revisao, alteracoes: envio });
    if (r.reiniciar) { estado = { revisao: 0, versoes: new Map() }; continue; }
    aplicarRemotos(r.pedidos, enviadas, estado);
    for (const id of r.recusados) recusados.set(id, enviadas.get(id));
    estado.revisao = r.revisao;
    gravarEstadoSinc(estado);
    continuar = r.mais || alteracoesPendentes(estado).length > 0;
  }
  await trocarCadastro(CADASTRO_CLIENTES);
}

function mostrarSituacao(nova = situacao) {
  situacao = nova;
  const ativa = sincronizacaoAtiva(), n = ativa ? totalPendentes() : 0;
  $('btnSinc').classList.toggle('hidden', !ativa);
  $('btnSinc').dataset.situacao = situacao;
  $('btnSinc').textContent = TEXTO_SINC[situacao] + (n && situacao !== 'sincronizando' ? ` · ${n} a enviar` : '');
  $('btnSair').classList.toggle('hidden', !ativa || situacao === 'entrar');
  $('ondeSalva').textContent = ativa
    ? 'Os pedidos ficam no banco de dados da confeitaria, com uma cópia neste aparelho.'
    : 'Os pedidos ficam salvos só neste navegador.';
}

// Uma troca por vez, mesmo com o app aberto em mais de uma aba. 
async function sincronizar() {
  if (!sincronizacaoAtiva()) return;
  clearTimeout(timerSinc);
  mostrarSituacao('sincronizando');
  try {
    await navigator.locks.request(TRAVA_SINC, trocarDiferencas);
    mostrarSituacao(totalRecusados() ? 'erro' : 'ok');
    if (recusados.size) avisar(`O servidor não aceitou ${recusados.size} pedido(s). Eles continuam neste aparelho: abra, confira e salve de novo.`);
    for (const c of CADASTROS) if (c.recusados.size) avisar(`O servidor não aceitou ${c.recusados.size} ${c.nome}. Eles continuam neste aparelho: abra, confira e salve de novo.`);
  } catch (e) {
    const semSessao = e instanceof ErroServidor && e.status === 401;
    mostrarSituacao(semSessao ? 'entrar' : e instanceof TypeError ? 'offline' : 'erro');
    if (!(e instanceof ErroServidor) && !(e instanceof TypeError)) console.error(e);
  } finally {
    produtosMudaram(); clientesMudaram();
    renderSeLivre();
  }
}

// Chamado a cada gravação local; espera um instante para juntar alterações seguidas.
function agendarSincronizacao() {
  if (!sincronizacaoAtiva()) return;
  recusadosAlterados();
  if (situacao === 'entrar') return mostrarSituacao();
  clearTimeout(timerSinc);
  timerSinc = setTimeout(sincronizar, ESPERA_SINC);
}
function recusadosAlterados() {
  const locais = versoesLocais();
  for (const [id, versao] of recusados) if (locais.get(id) !== versao) recusados.delete(id);
  for (const c of CADASTROS)
    for (const [id, versao] of c.recusados) if (registroPorId(c, id)?.atualizado !== versao) c.recusados.delete(id);
}

/* Entrar e sair */
function abrirEntrada() {
  $('formEntrar').reset();
  $('erroEntrar').classList.add('hidden');
  if (!$('entrar').open) $('entrar').showModal();
}
$('formEntrar').addEventListener('submit', async e => {
  e.preventDefault();
  $('btnEntrar').disabled = true;
  try {
    await chamarServidor('entrar', { senha: $('senha').value });
    $('entrar').close();
    await sincronizar();
  } catch (erro) {
    $('erroEntrar').textContent = erro instanceof ErroServidor ? erro.message : 'Sem conexão. Tente de novo quando a internet voltar.';
    $('erroEntrar').classList.remove('hidden');
  } finally { $('btnEntrar').disabled = false; }
});
$('btnFecharEntrar').onclick = () => $('entrar').close();
$('btnSinc').onclick = () => situacao === 'entrar' ? abrirEntrada() : sincronizar();

$('btnSair').onclick = async () => {
  if (!await perguntar('Sair e apagar os pedidos e cadastros deste aparelho? Eles continuam no banco de dados.', [['Sair', true, 'bg-terra text-white']])) return;
  let saiu = false;
  try {
    // Na mesma trava da sincronização, para outra aba não regravar os pedidos depois da saída.
    await navigator.locks.request(TRAVA_SINC, async () => {
      await trocarDiferencas();
      if (totalRecusados()) return;
      await chamarServidor('sair', {});
      saiu = true;
      // Um pedido, produto ou cliente salvo durante a saída ainda não chegou ao banco: nesse caso, mantém a cópia local.
      if (totalPendentes()) return;
      for (const chave of [CHAVE, CHAVE_EXCLUIDOS, CHAVE_SINC, CHAVE_PRODUTOS, CHAVE_SINC_PRODUTOS, CHAVE_CLIENTES, CHAVE_SINC_CLIENTES]) localStorage.removeItem(chave);
      pedidos = []; produtos = []; clientes = [];
    });
  } catch {}
  render(); produtosMudaram(); clientesMudaram();
  if (!saiu) return toast('Não foi possível sincronizar antes de sair. Nada foi apagado.');
  mostrarSituacao('entrar');
  if (totalPendentes()) toast('Há alterações não enviadas. Entre de novo para enviá-las.');
};

/* Início */
async function iniciarSincronizacao() {
  mostrarSituacao();
  if (!location.protocol.startsWith('http')) return;
  try {
    const { autenticado } = await chamarServidor('sessao');
    if (typeof autenticado !== 'boolean') return;
    localStorage.setItem(CHAVE_SERVIDOR, '1');
    if (autenticado) return sincronizar();
    mostrarSituacao('entrar'); abrirEntrada();
  } catch (e) { mostrarSituacao(e instanceof ErroServidor ? 'erro' : 'offline'); }
}
const sincronizarSeVisivel = () => { if (!document.hidden && situacao !== 'entrar' && situacao !== 'sincronizando') sincronizar(); };
window.addEventListener('online', sincronizarSeVisivel);
document.addEventListener('visibilitychange', sincronizarSeVisivel);
setInterval(sincronizarSeVisivel, INTERVALO_SINC);
