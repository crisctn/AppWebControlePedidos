/* Sincronização de uma tabela com os aparelhos: cada um envia o que mudou e recebe o que veio depois da última revisão que conhece */
import { ErroHttp } from './http.js';

const MAX_ALTERACOES = 200;
const POR_PAGINA = 500;

export const texto = v => typeof v === 'string';
export const inteiro = v => Number.isSafeInteger(v) && v >= 0;
export const idValido = v => texto(v) && v.length > 0 && v.length <= 100;

/**
 * Grava as alterações de um aparelho e devolve o que mudou desde a revisão que ele conhece.
 * Os registros enviados voltam sempre, com a versão que prevaleceu no banco.
 * A tabela precisa das colunas id, revisao e atualizado; `gravar` recebe o lote em JSON e mantém a versão mais recente.
 */
export async function sincronizarTabela(db, { desde, alteracoes }, { tabela, campo, valida, normaliza, gravar, paraApp }) {
  if (!inteiro(desde) || !Array.isArray(alteracoes) || alteracoes.length > MAX_ALTERACOES) throw new ErroHttp(400, 'Sincronização inválida.');
  const agora = Date.now();
  const valido = a => !!a && idValido(a.id) && inteiro(a.atualizado) && valida(a);
  // Um relógio adiantado não pode fazer uma alteração vencer as que ainda virão.
  const aceitas = alteracoes.filter(valido).map(a => normaliza(a, Math.min(a.atualizado, agora)));
  const recusados = alteracoes.filter(a => !valido(a)).map(a => a?.id).filter(texto);

  const consultas = [
    db.prepare(`SELECT COALESCE(MAX(revisao), 0) AS ultima FROM ${tabela}`),
    db.prepare(`SELECT * FROM ${tabela} WHERE revisao > ? ORDER BY revisao LIMIT ?`).bind(desde, POR_PAGINA)
  ];
  if (aceitas.length) {
    consultas.unshift(db.prepare(gravar).bind(JSON.stringify(aceitas)));
    consultas.push(db.prepare(`SELECT * FROM ${tabela} WHERE id IN (SELECT value FROM json_each(?))`).bind(JSON.stringify(aceitas.map(a => a.id))));
  }
  const respostas = await db.batch(consultas);
  if (aceitas.length) respostas.shift();
  const [{ results: [{ ultima }] }, { results: novidades }, enviados] = respostas;

  const linhas = new Map([...novidades, ...(enviados?.results ?? [])].map(l => [l.id, l]));
  return {
    revisao: novidades.at(-1)?.revisao ?? desde,
    mais: novidades.length === POR_PAGINA,
    // O banco voltou a um ponto anterior ao que o aparelho conhece: ele precisa recomeçar.
    reiniciar: desde > ultima,
    [campo]: [...linhas.values()].map(paraApp),
    recusados
  };
}
