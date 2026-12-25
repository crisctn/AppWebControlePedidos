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
// Versões que o servidor não aceitou ({ id: versão }); só são reenviadas se o pedido ou produto mudar.
const recusados = new Map(), recusadosProdutos = new Map();
const totalRecusados = () => recusados.size + recusadosProdutos.size;

/* Estado: última revisão recebida e a versão de cada registro que o servidor já conhece (pedidos e produtos têm o seu). */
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

/* Produtos: nunca são excluídos, só desativados, então basta comparar versões. */
function produtosPendentes({ versoes }) {
  return produtos.filter(p => versoes.get(p.id) !== p.atualizado && recusadosProdutos.get(p.id) !== p.atualizado);
}

function aplicarProdutosRemotos(remotos, enviadas, estado) {
  for (const remoto of remotos) {
    const p = validarProduto(remoto);
    if (!p) continue;
    const atual = produtoPorId(p.id);
    if (atual && atual.atualizado !== estado.versoes.get(p.id) && atual.atualizado !== enviadas.get(p.id)) continue;
    if (atual) Object.assign(atual, p); else produtos.push(p);
    estado.versoes.set(p.id, p.atualizado);
  }
  if (!gravarProdutos()) throw new Error('Não foi possível salvar neste aparelho.');
}

async function trocarProdutos() {
  let estado = lerEstadoSinc(CHAVE_SINC_PRODUTOS), continuar = true;
  if ([...estado.versoes.keys()].some(id => !produtoPorId(id))) estado = { revisao: 0, versoes: new Map() };
  while (continuar) {
    const envio = produtosPendentes(estado).slice(0, LOTE_SINC);
    const enviadas = new Map(envio.map(p => [p.id, p.atualizado]));
    const r = await chamarServidor('produtos/sincronizar', { desde: estado.revisao, alteracoes: envio });
    if (r.reiniciar) { estado = { revisao: 0, versoes: new Map() }; continue; }
    aplicarProdutosRemotos(r.produtos, enviadas, estado);
    for (const id of r.recusados) recusadosProdutos.set(id, enviadas.get(id));
    estado.revisao = r.revisao;
    gravarEstadoSinc(estado, CHAVE_SINC_PRODUTOS);
    continuar = r.mais || produtosPendentes(estado).length > 0;
  }
}

const totalPendentes = () => alteracoesPendentes(lerEstadoSinc()).length + produtosPendentes(lerEstadoSinc(CHAVE_SINC_PRODUTOS)).length;

// Produtos primeiro, para a tela de pedido já ter o cadastro.
async function trocarDiferencas() {
  await trocarProdutos();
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
    if (recusadosProdutos.size) avisar(`O servidor não aceitou ${recusadosProdutos.size} produto(s). Eles continuam neste aparelho: abra, confira e salve de novo.`);
  } catch (e) {
    const semSessao = e instanceof ErroServidor && e.status === 401;
    mostrarSituacao(semSessao ? 'entrar' : e instanceof TypeError ? 'offline' : 'erro');
    if (!(e instanceof ErroServidor) && !(e instanceof TypeError)) console.error(e);
  } finally {
    produtosMudaram();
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
  for (const [id, versao] of recusadosProdutos) if (produtoPorId(id)?.atualizado !== versao) recusadosProdutos.delete(id);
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
  if (!await perguntar('Sair e apagar os pedidos deste aparelho? Eles continuam no banco de dados.', [['Sair', true, 'bg-terra text-white']])) return;
  let saiu = false;
  try {
    // Na mesma trava da sincronização, para outra aba não regravar os pedidos depois da saída.
    await navigator.locks.request(TRAVA_SINC, async () => {
      await trocarDiferencas();
      if (totalRecusados()) return;
      await chamarServidor('sair', {});
      saiu = true;
      // Um pedido ou produto salvo durante a saída ainda não chegou ao banco: nesse caso, mantém a cópia local.
      if (totalPendentes()) return;
      for (const chave of [CHAVE, CHAVE_EXCLUIDOS, CHAVE_SINC, CHAVE_PRODUTOS, CHAVE_SINC_PRODUTOS]) localStorage.removeItem(chave);
      pedidos = []; produtos = [];
    });
  } catch {}
  render(); produtosMudaram();
  if (!saiu) return toast('Não foi possível sincronizar antes de sair. Nada foi apagado.');
  mostrarSituacao('entrar');
  if (pedidos.length) toast('Há alterações não enviadas. Entre de novo para enviá-las.');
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
