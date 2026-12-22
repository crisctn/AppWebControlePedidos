/* Login por senha única da confeitaria, com sessão em cookie */
import { ErroHttp } from './http.js';

const COOKIE = '__Host-sessao';
const DURACAO_SESSAO = 90 * 24 * 60 * 60 * 1000;
const JANELA_TENTATIVAS = 15 * 60 * 1000;
const MAX_TENTATIVAS = 10;
const TAMANHO_MINIMO_SENHA = 12;

const bytes = texto => new TextEncoder().encode(texto);
const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');

function senhaDoServidor(env) {
  const senha = env.SENHA_ACESSO;
  if (!senha || senha.length < TAMANHO_MINIMO_SENHA)
    throw new ErroHttp(503, `O servidor precisa de uma senha de acesso com pelo menos ${TAMANHO_MINIMO_SENHA} caracteres.`);
  return senha;
}

// A senha entra no cálculo: trocá-la encerra a sessão de todos os aparelhos.
async function resumir(token, senha) {
  const chave = await crypto.subtle.importKey('raw', bytes(senha), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', chave, bytes(token)));
}

async function senhasIguais(a, b) {
  const [x, y] = await Promise.all([a, b].map(s => crypto.subtle.digest('SHA-256', bytes(s))));
  return crypto.subtle.timingSafeEqual(x, y);
}

function tokenDoCookie(request) {
  const par = (request.headers.get('Cookie') || '').split('; ').find(c => c.startsWith(COOKIE + '='));
  return par?.slice(COOKIE.length + 1);
}

const cookie = (valor, segundos) => `${COOKIE}=${valor}; Path=/; Max-Age=${segundos}; HttpOnly; Secure; SameSite=Strict`;

// Um cliente IPv6 costuma controlar um bloco /64 inteiro, então o limite vale para o bloco.
function origemDoPedido(request) {
  const ip = request.headers.get('CF-Connecting-IP') || 'local';
  if (!ip.includes(':')) return ip;
  const [inicio, fim = ''] = ip.split('::');
  const grupos = inicio.split(':'), finais = fim ? fim.split(':') : [];
  if (ip.includes('::')) while (grupos.length + finais.length < 8) grupos.push('0');
  return [...grupos, ...finais].slice(0, 4).map(g => g || '0').join(':');
}

// Conta a tentativa antes de conferir a senha, para que envios simultâneos não escapem do limite.
async function registrarTentativa(db, origem, agora) {
  const vencida = agora - JANELA_TENTATIVAS;
  const [, { results }] = await db.batch([
    db.prepare('DELETE FROM tentativas_login WHERE inicio < ?').bind(vencida),
    db.prepare(`INSERT INTO tentativas_login (origem, falhas, inicio) VALUES (?, 1, ?)
      ON CONFLICT (origem) DO UPDATE SET falhas = falhas + 1 RETURNING falhas`).bind(origem, agora)
  ]);
  if (results[0].falhas > MAX_TENTATIVAS) throw new ErroHttp(429, 'Muitas tentativas. Aguarde 15 minutos.');
}

export async function autenticado(request, env) {
  const senha = senhaDoServidor(env), token = tokenDoCookie(request);
  if (!token) return false;
  const sessao = await env.DB.prepare('SELECT 1 FROM sessoes WHERE resumo = ? AND expira > ?')
    .bind(await resumir(token, senha), Date.now()).first();
  return sessao !== null;
}

// Devolve o cookie da nova sessão.
export async function entrar(request, env, senhaInformada) {
  const senha = senhaDoServidor(env), agora = Date.now(), origem = origemDoPedido(request);
  await registrarTentativa(env.DB, origem, agora);
  if (typeof senhaInformada !== 'string' || !await senhasIguais(senhaInformada, senha)) throw new ErroHttp(401, 'Senha incorreta.');
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM tentativas_login WHERE origem = ?').bind(origem),
    env.DB.prepare('DELETE FROM sessoes WHERE expira <= ?').bind(agora),
    env.DB.prepare('INSERT INTO sessoes (resumo, expira) VALUES (?, ?)').bind(await resumir(token, senha), agora + DURACAO_SESSAO)
  ]);
  return cookie(token, DURACAO_SESSAO / 1000);
}

// Devolve o cookie que apaga o do aparelho.
export async function sair(request, env) {
  const token = tokenDoCookie(request);
  if (token) await env.DB.prepare('DELETE FROM sessoes WHERE resumo = ?').bind(await resumir(token, senhaDoServidor(env))).run();
  return cookie('', 0);
}
