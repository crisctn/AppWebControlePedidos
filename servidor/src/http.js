/* Respostas JSON e leitura do corpo das requisições */

export class ErroHttp extends Error {
  constructor(status, mensagem) {
    super(mensagem);
    this.status = status;
  }
}

export const json = (dados, { status = 200, headers = {} } = {}) =>
  Response.json(dados, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });

export async function lerJson(request, limite) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json')) throw new ErroHttp(415, 'Envie os dados em JSON.');
  if (Number(request.headers.get('Content-Length')) > limite) throw new ErroHttp(413, 'Envio grande demais.');
  const texto = await request.text();
  if (texto.length > limite) throw new ErroHttp(413, 'Envio grande demais.');
  let dados;
  try { dados = JSON.parse(texto); } catch { throw new ErroHttp(400, 'JSON inválido.'); }
  if (!dados || typeof dados !== 'object') throw new ErroHttp(400, 'JSON inválido.');
  return dados;
}
