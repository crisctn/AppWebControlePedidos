/* Testes do servidor no simulador oficial do Cloudflare, com um banco SQLite novo a cada teste */
import assert from 'node:assert/strict';
import { after, before, beforeEach, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createTestHarness } from 'wrangler';

const SENHA = 'senha-so-para-testes';
const ORIGEM = 'https://pedidos.test';
const opcoes = senha => ({
  root: fileURLToPath(new URL('..', import.meta.url)),
  workers: [{ configPath: 'wrangler.jsonc', secrets: { SENHA_ACESSO: senha } }]
});

const servidor = createTestHarness(opcoes(SENHA));
const banco = async () => (await servidor.getWorker().getEnv()).DB;

before(() => servidor.listen());
beforeEach(async () => {
  await servidor.reset();
  await servidor.getWorker().applyD1Migrations('DB');
});
after(() => servidor.close());

const chamar = (rota, { corpo, cookie, headers } = {}) => servidor.fetch(`${ORIGEM}/api/${rota}`, {
  method: corpo ? 'POST' : 'GET',
  headers: { Origin: ORIGEM, 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }), ...headers },
  body: corpo && JSON.stringify(corpo)
});
const entrar = (senha = SENHA, headers) => chamar('entrar', { corpo: { senha }, headers });
const cookieDe = resposta => resposta.headers.get('Set-Cookie').split(';')[0];
async function sincronizar(cookie, desde, ...alteracoes) {
  const r = await chamar('sincronizar', { cookie, corpo: { desde, alteracoes } });
  assert.equal(r.status, 200);
  return r.json();
}
const pedido = (id, atualizado, mudancas) => ({
  id, atualizado, nome: 'Ana', telefone: '(71) 99999-9999', data: '2026-12-24', hora: '15:00',
  itens: [{ descricao: 'Bolo', quantidade: 2, valorUnitario: 5000 }], obs: '', total: 10000, sinal: 5000, dataSinal: '2026-12-20',
  recebido: 0, dataRecebido: '', forma: 'retirada', endereco: '', status: 'confirmado', ...mudancas
});

test('sem login não sincroniza', async () => {
  const r = await chamar('sincronizar', { corpo: { desde: 0, alteracoes: [] } });
  assert.equal(r.status, 401);
});

test('login cria sessão, sair encerra', async () => {
  const r = await entrar();
  assert.match(r.headers.get('Set-Cookie'), /HttpOnly; Secure; SameSite=Strict/);
  const cookie = cookieDe(r);
  assert.deepEqual(await (await chamar('sessao', { cookie })).json(), { autenticado: true });
  await chamar('sair', { cookie, corpo: {} });
  assert.deepEqual(await (await chamar('sessao', { cookie })).json(), { autenticado: false });
});

test('trocar a senha encerra as sessões', async () => {
  const cookie = cookieDe(await entrar());
  await servidor.update(opcoes('outra-senha-bem-longa'));
  const { autenticado } = await (await chamar('sessao', { cookie })).json();
  assert.equal(autenticado, false);
});

test('recusa senha errada e bloqueia após dez tentativas, inclusive no mesmo bloco IPv6', async () => {
  for (let i = 0; i < 10; i++) assert.equal((await entrar('errada', { 'CF-Connecting-IP': `2001:db8:1:2::${i}` })).status, 401);
  assert.equal((await entrar(SENHA, { 'CF-Connecting-IP': '2001:db8:1:2:9::1' })).status, 429);
  assert.equal((await entrar(SENHA, { 'CF-Connecting-IP': '2001:db8:1:3::1' })).status, 200);
});

test('recusa funcionar com senha curta no servidor', async () => {
  await servidor.update(opcoes('curta'));
  assert.equal((await entrar('curta')).status, 503);
});

test('recusa envio vindo de outro site', async () => {
  assert.equal((await entrar(SENHA, { Origin: 'https://outro.test' })).status, 403);
});

test('pedido de um aparelho chega igual ao outro', async () => {
  const cookie = cookieDe(await entrar());
  await sincronizar(cookie, 0, pedido('a', 1000), pedido('b', 1000));
  const r = await sincronizar(cookie, 0);
  assert.deepEqual(r.pedidos, [pedido('a', 1000), pedido('b', 1000)]);
  assert.deepEqual((await sincronizar(cookie, r.revisao)).pedidos, []);
});

test('vale a alteração mais recente e quem enviou a antiga recebe a que prevaleceu', async () => {
  const cookie = cookieDe(await entrar());
  const { revisao } = await sincronizar(cookie, 0, pedido('a', 2000, { status: 'pronto' }));
  const r = await sincronizar(cookie, revisao, pedido('a', 1000));
  assert.equal(r.pedidos[0].status, 'pronto');
});

test('exclusão apaga os dados do cliente e chega aos outros aparelhos', async () => {
  const cookie = cookieDe(await entrar());
  const { revisao } = await sincronizar(cookie, 0, pedido('a', 1000));
  await sincronizar(cookie, revisao, { id: 'a', atualizado: 2000, excluido: true });
  assert.deepEqual((await sincronizar(cookie, revisao)).pedidos, [{ id: 'a', atualizado: 2000, excluido: true }]);
  const linha = await (await banco()).prepare('SELECT nome, telefone, itens, endereco FROM pedidos').first();
  assert.deepEqual(linha, { nome: '', telefone: '', itens: '[]', endereco: '' });
});

test('relógio adiantado não trava alterações futuras', async () => {
  const cookie = cookieDe(await entrar());
  const { pedidos } = await sincronizar(cookie, 0, pedido('a', Date.now() + 1e9));
  assert.ok(pedidos[0].atualizado <= Date.now());
});

test('pedido inválido é recusado sem impedir os demais', async () => {
  const cookie = cookieDe(await entrar());
  const r = await sincronizar(cookie, 0, pedido('ruim', 1000, { status: 'x' }), pedido('bom', 1000));
  assert.deepEqual(r.recusados, ['ruim']);
  assert.deepEqual(r.pedidos.map(p => p.id), ['bom']);
});

test('muitos pedidos chegam em páginas, sem faltar nenhum', async () => {
  const cookie = cookieDe(await entrar()), ids = Array.from({ length: 1100 }, (_, i) => `p${i}`);
  for (let i = 0; i < ids.length; i += 200) await sincronizar(cookie, 0, ...ids.slice(i, i + 200).map(id => pedido(id, 1000)));
  const recebidos = new Set();
  let desde = 0, r;
  do {
    r = await sincronizar(cookie, desde);
    r.pedidos.forEach(p => recebidos.add(p.id));
    desde = r.revisao;
  } while (r.mais);
  assert.equal(recebidos.size, ids.length);
});

test('avisa o aparelho quando o banco voltou a um ponto anterior', async () => {
  const cookie = cookieDe(await entrar());
  assert.equal((await sincronizar(cookie, 99)).reiniciar, true);
  assert.equal((await sincronizar(cookie, 0)).reiniciar, false);
});

test('publica o app, mas não o resto do repositório', async () => {
  const inicio = await servidor.fetch(`${ORIGEM}/`);
  assert.match(await inicio.text(), /Pedidos - Bebel Melo/);
  assert.match(inicio.headers.get('Content-Security-Policy'), /default-src 'self'/);
  for (const arquivo of ['js/app.js', 'img/logo.png'])
    assert.equal((await servidor.fetch(`${ORIGEM}/${arquivo}`)).status, 200, arquivo);
  for (const arquivo of ['README.md', '.git/config', 'servidor/wrangler.jsonc', 'servidor/src/index.js', '.assetsignore'])
    assert.equal((await servidor.fetch(`${ORIGEM}/${arquivo}`)).status, 404, arquivo);
});

const produto = (id, atualizado, mudancas) => ({ id, atualizado, descricao: 'Bolo Ninho', categoria: 'Bolos', tamanho: '2 kg', detalhes: 'Recheio de leite Ninho',
  preco: 12000, ativo: true, ...mudancas });
async function sincronizarProdutos(cookie, desde, ...alteracoes) {
  const r = await chamar('produtos/sincronizar', { cookie, corpo: { desde, alteracoes } });
  assert.equal(r.status, 200);
  return r.json();
}

test('sem login não sincroniza produtos', async () => {
  const r = await chamar('produtos/sincronizar', { corpo: { desde: 0, alteracoes: [] } });
  assert.equal(r.status, 401);
});

test('produto de um aparelho chega igual ao outro e vale a alteração mais recente', async () => {
  const cookie = cookieDe(await entrar());
  await sincronizarProdutos(cookie, 0, produto('a', 2000, { preco: 15000 }), produto('b', 1000, { ativo: false }));
  const r = await sincronizarProdutos(cookie, 0, produto('a', 1000));
  assert.deepEqual(r.produtos, [produto('a', 2000, { preco: 15000 }), produto('b', 1000, { ativo: false })]);
  assert.deepEqual((await sincronizarProdutos(cookie, r.revisao)).produtos, []);
});

test('produto inválido é recusado sem impedir os demais', async () => {
  const cookie = cookieDe(await entrar());
  const r = await sincronizarProdutos(cookie, 0, produto('sem-nome', 1000, { descricao: ' ' }), produto('preco', 1000, { preco: -1 }),
    produto('ativo', 1000, { ativo: 1 }), produto('tamanho', 1000, { tamanho: 'x'.repeat(41) }), produto('bom', 1000, { descricao: '  Brigadeiro  ' }));
  assert.deepEqual(r.recusados, ['sem-nome', 'preco', 'ativo', 'tamanho']);
  assert.deepEqual(r.produtos.map(p => [p.id, p.descricao]), [['bom', 'Brigadeiro']]);
});

test('aparelho com o app anterior altera o preço sem apagar categoria, tamanho e descrição', async () => {
  const cookie = cookieDe(await entrar());
  await sincronizarProdutos(cookie, 0, produto('a', 1000));
  const antigo = (id, atualizado) => ({ id, atualizado, descricao: 'Bolo Ninho', preco: 13000, ativo: true });
  const r = await sincronizarProdutos(cookie, 0, antigo('a', 2000), antigo('novo', 1000));
  assert.deepEqual(r.produtos, [produto('a', 2000, { preco: 13000 }), produto('novo', 1000, { preco: 13000, categoria: '', tamanho: '', detalhes: '' })]);
});

test('produtos e pedidos têm revisões independentes', async () => {
  const cookie = cookieDe(await entrar());
  await sincronizar(cookie, 0, pedido('a', 1000), pedido('b', 1000));
  const r = await sincronizarProdutos(cookie, 0, produto('p', 1000));
  assert.equal(r.revisao, 1);
  assert.equal((await sincronizar(cookie, 0)).pedidos.length, 2);
});

test('item do pedido guarda o produto escolhido; pedido antigo sem produto continua valendo', async () => {
  const cookie = cookieDe(await entrar());
  const itens = [{ produtoId: 'p1', descricao: 'Bolo', quantidade: 1, valorUnitario: 5000 }, { descricao: 'Vela', quantidade: 2, valorUnitario: 0 }];
  const r = await sincronizar(cookie, 0, pedido('a', 1000, { itens, total: 5000 }), pedido('ruim', 1000, { itens: [{ ...itens[0], produtoId: '' }] }));
  assert.deepEqual(r.recusados, ['ruim']);
  assert.deepEqual(r.pedidos[0].itens, itens);
});

const cliente = (id, atualizado, mudancas) => ({ id, atualizado, nome: 'Ana', telefone: '(71) 99999-9999', obs: 'Alergia a nozes', excluido: false, ...mudancas });
async function sincronizarClientes(cookie, desde, ...alteracoes) {
  const r = await chamar('clientes/sincronizar', { cookie, corpo: { desde, alteracoes } });
  assert.equal(r.status, 200);
  return r.json();
}

test('sem login não sincroniza clientes', async () => {
  const r = await chamar('clientes/sincronizar', { corpo: { desde: 0, alteracoes: [] } });
  assert.equal(r.status, 401);
});

test('cliente de um aparelho chega igual ao outro e vale a alteração mais recente', async () => {
  const cookie = cookieDe(await entrar());
  await sincronizarClientes(cookie, 0, cliente('a', 2000, { obs: 'Nova' }), cliente('b', 1000, { obs: '' }));
  const r = await sincronizarClientes(cookie, 0, cliente('a', 1000));
  assert.deepEqual(r.clientes, [cliente('a', 2000, { obs: 'Nova' }), cliente('b', 1000, { obs: '' })]);
  assert.deepEqual((await sincronizarClientes(cookie, r.revisao)).clientes, []);
});

test('cliente inválido é recusado sem impedir os demais', async () => {
  const cookie = cookieDe(await entrar());
  const r = await sincronizarClientes(cookie, 0, cliente('sem-nome', 1000, { nome: ' ' }), cliente('telefone', 1000, { telefone: 71 }), cliente('sem-telefone', 1000, { telefone: ' ' }),
    cliente('obs', 1000, { obs: 'x'.repeat(501) }), cliente('bom', 1000, { nome: '  Bia  ' }));
  assert.deepEqual(r.recusados, ['sem-nome', 'telefone', 'sem-telefone', 'obs']);
  assert.deepEqual(r.clientes.map(c => [c.id, c.nome]), [['bom', 'Bia']]);
});

test('excluir cliente apaga os dados pessoais e chega aos outros aparelhos', async () => {
  const cookie = cookieDe(await entrar()), apagado = cliente('a', 2000, { nome: '', telefone: '', obs: '', excluido: true });
  const { revisao } = await sincronizarClientes(cookie, 0, cliente('a', 1000));
  await sincronizarClientes(cookie, revisao, cliente('a', 2000, { excluido: true }));
  assert.deepEqual((await sincronizarClientes(cookie, revisao)).clientes, [apagado]);
  const linha = await (await banco()).prepare('SELECT nome, telefone, obs FROM clientes').first();
  assert.deepEqual(linha, { nome: '', telefone: '', obs: '' });
});
