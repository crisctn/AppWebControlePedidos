/* Validação e sincronização dos pedidos com o banco SQLite */
import { ErroHttp } from './http.js';

const MAX_ALTERACOES = 200;
const POR_PAGINA = 500;
const MAX_CARACTERES_PEDIDO = 20000;
const STATUS = ['orcamento', 'confirmado', 'producao', 'pronto', 'entregue'];

const texto = v => typeof v === 'string';
const inteiro = v => Number.isSafeInteger(v) && v >= 0;
const data = v => texto(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const dataOpcional = v => v === '' || data(v);
const itemValido = i => !!i && texto(i.descricao) && inteiro(i.quantidade) && i.quantidade > 0 && inteiro(i.valorUnitario);
const idValido = v => texto(v) && v.length > 0 && v.length <= 100;

// Mesmos campos que js/armazenamento.js produz no app.
const pedidoValido = p => texto(p.nome) && p.nome.trim() !== '' && texto(p.telefone) && data(p.data)
  && texto(p.hora) && /^\d{2}:\d{2}$/.test(p.hora) && Array.isArray(p.itens) && p.itens.every(itemValido)
  && texto(p.obs) && inteiro(p.total) && inteiro(p.sinal) && dataOpcional(p.dataSinal)
  && inteiro(p.recebido) && dataOpcional(p.dataRecebido) && ['retirada', 'entrega'].includes(p.forma)
  && texto(p.endereco) && STATUS.includes(p.status) && JSON.stringify(p).length <= MAX_CARACTERES_PEDIDO;

const alteracaoValida = a => !!a && idValido(a.id) && inteiro(a.atualizado) && (a.excluido === true || pedidoValido(a));

// Um relógio adiantado não pode fazer uma alteração vencer as que ainda virão.
function normalizar(a, agora) {
  const atualizado = Math.min(a.atualizado, agora);
  if (a.excluido === true) return { id: a.id, atualizado, excluido: 1 };
  return { ...a, atualizado, excluido: 0, itens: a.itens.map(({ descricao, quantidade, valorUnitario }) => ({ descricao, quantidade, valorUnitario })) };
}

// Uma única instrução para o lote todo: o plano gratuito limita as consultas por requisição.
// Vence a alteração mais recente de cada pedido.
const GRAVAR = `
  INSERT INTO pedidos (id, revisao, atualizado, excluido, nome, telefone, data, hora, itens, obs,
    total, sinal, data_sinal, recebido, data_recebido, forma, endereco, status)
  SELECT value ->> 'id', (SELECT COALESCE(MAX(revisao), 0) FROM pedidos) + key + 1, value ->> 'atualizado', value ->> 'excluido',
    COALESCE(value ->> 'nome', ''), COALESCE(value ->> 'telefone', ''), COALESCE(value ->> 'data', ''), COALESCE(value ->> 'hora', ''),
    COALESCE(value -> 'itens', '[]'), COALESCE(value ->> 'obs', ''), COALESCE(value ->> 'total', 0), COALESCE(value ->> 'sinal', 0),
    COALESCE(value ->> 'dataSinal', ''), COALESCE(value ->> 'recebido', 0), COALESCE(value ->> 'dataRecebido', ''),
    COALESCE(value ->> 'forma', 'retirada'), COALESCE(value ->> 'endereco', ''), COALESCE(value ->> 'status', 'orcamento')
  FROM json_each(?1) WHERE true
  ON CONFLICT (id) DO UPDATE SET
    revisao = excluded.revisao, atualizado = excluded.atualizado, excluido = excluded.excluido, nome = excluded.nome,
    telefone = excluded.telefone, data = excluded.data, hora = excluded.hora, itens = excluded.itens, obs = excluded.obs,
    total = excluded.total, sinal = excluded.sinal, data_sinal = excluded.data_sinal, recebido = excluded.recebido,
    data_recebido = excluded.data_recebido, forma = excluded.forma, endereco = excluded.endereco, status = excluded.status
  WHERE excluded.atualizado > pedidos.atualizado`;

function paraApp(l) {
  if (l.excluido) return { id: l.id, atualizado: l.atualizado, excluido: true };
  return {
    id: l.id, atualizado: l.atualizado, nome: l.nome, telefone: l.telefone, data: l.data, hora: l.hora, itens: JSON.parse(l.itens),
    obs: l.obs, total: l.total, sinal: l.sinal, dataSinal: l.data_sinal, recebido: l.recebido, dataRecebido: l.data_recebido,
    forma: l.forma, endereco: l.endereco, status: l.status
  };
}

/**
 * Grava as alterações de um aparelho e devolve o que mudou desde a revisão que ele conhece.
 * Os pedidos enviados voltam sempre, com a versão que prevaleceu no banco.
 */
export async function sincronizar(db, { desde, alteracoes }) {
  if (!inteiro(desde) || !Array.isArray(alteracoes) || alteracoes.length > MAX_ALTERACOES) throw new ErroHttp(400, 'Sincronização inválida.');
  const agora = Date.now();
  const aceitas = alteracoes.filter(alteracaoValida).map(a => normalizar(a, agora));
  const recusados = alteracoes.filter(a => !alteracaoValida(a)).map(a => a?.id).filter(texto);

  const consultas = [
    db.prepare('SELECT COALESCE(MAX(revisao), 0) AS ultima FROM pedidos'),
    db.prepare('SELECT * FROM pedidos WHERE revisao > ? ORDER BY revisao LIMIT ?').bind(desde, POR_PAGINA)
  ];
  if (aceitas.length) {
    consultas.unshift(db.prepare(GRAVAR).bind(JSON.stringify(aceitas)));
    consultas.push(db.prepare('SELECT * FROM pedidos WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(aceitas.map(a => a.id))));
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
    pedidos: [...linhas.values()].map(paraApp),
    recusados
  };
}
