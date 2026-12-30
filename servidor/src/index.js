/* API do app: login e sincronização. Os arquivos do app são servidos pelo próprio Cloudflare. */
import { autenticado, entrar, sair } from './autenticacao.js';
import { sincronizarClientes } from './clientes.js';
import { ErroHttp, json, lerJson } from './http.js';
import { sincronizar } from './pedidos.js';
import { sincronizarProdutos } from './produtos.js';

const LIMITE_LOGIN = 2000;
const LIMITE_SINCRONIZACAO = 1500000;

async function exigirLogin(request, env) {
  if (!await autenticado(request, env)) throw new ErroHttp(401, 'Entre com a senha para sincronizar.');
}

const rotas = {
  'GET /api/sessao': async (request, env) => json({ autenticado: await autenticado(request, env) }),

  'POST /api/entrar': async (request, env) => {
    const { senha } = await lerJson(request, LIMITE_LOGIN);
    return json({ autenticado: true }, { headers: { 'Set-Cookie': await entrar(request, env, senha) } });
  },

  'POST /api/sair': async (request, env) =>
    json({ autenticado: false }, { headers: { 'Set-Cookie': await sair(request, env) } }),

  'POST /api/sincronizar': async (request, env) => {
    await exigirLogin(request, env);
    return json(await sincronizar(env.DB, await lerJson(request, LIMITE_SINCRONIZACAO)));
  },

  'POST /api/produtos/sincronizar': async (request, env) => {
    await exigirLogin(request, env);
    return json(await sincronizarProdutos(env.DB, await lerJson(request, LIMITE_SINCRONIZACAO)));
  },

  'POST /api/clientes/sincronizar': async (request, env) => {
    await exigirLogin(request, env);
    return json(await sincronizarClientes(env.DB, await lerJson(request, LIMITE_SINCRONIZACAO)));
  }
};

export default {
  async fetch(request, env) {
    const { pathname, origin } = new URL(request.url);
    try {
      const rota = rotas[`${request.method} ${pathname}`];
      if (!rota) throw new ErroHttp(404, 'Endereço não encontrado.');
      if (request.method !== 'GET' && request.headers.get('Origin') !== origin) throw new ErroHttp(403, 'Origem não permitida.');
      return await rota(request, env);
    } catch (e) {
      if (e instanceof ErroHttp) return json({ erro: e.message }, { status: e.status });
      console.error(e);
      return json({ erro: 'Erro interno do servidor.' }, { status: 500 });
    }
  }
};
