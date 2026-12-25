/* Validação e sincronização dos pedidos com o banco SQLite */
import { idValido, inteiro, sincronizarTabela, texto } from './colecao.js';

const MAX_CARACTERES_PEDIDO = 20000;
const STATUS = ['orcamento', 'confirmado', 'producao', 'pronto', 'entregue'];

const data = v => texto(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const dataOpcional = v => v === '' || data(v);
// produtoId aponta para o cadastro; pedidos anteriores ao cadastro não o têm.
const itemValido = i => !!i && (i.produtoId === undefined || idValido(i.produtoId)) && texto(i.descricao)
  && inteiro(i.quantidade) && i.quantidade > 0 && inteiro(i.valorUnitario);

// Mesmos campos que js/armazenamento.js produz no app.
const pedidoValido = p => texto(p.nome) && p.nome.trim() !== '' && texto(p.telefone) && data(p.data)
  && texto(p.hora) && /^\d{2}:\d{2}$/.test(p.hora) && Array.isArray(p.itens) && p.itens.every(itemValido)
  && texto(p.obs) && inteiro(p.total) && inteiro(p.sinal) && dataOpcional(p.dataSinal)
  && inteiro(p.recebido) && dataOpcional(p.dataRecebido) && ['retirada', 'entrega'].includes(p.forma)
  && texto(p.endereco) && STATUS.includes(p.status) && JSON.stringify(p).length <= MAX_CARACTERES_PEDIDO;

const alteracaoValida = a => a.excluido === true || pedidoValido(a);

function normalizar(a, atualizado) {
  if (a.excluido === true) return { id: a.id, atualizado, excluido: 1 };
  const itens = a.itens.map(({ produtoId, descricao, quantidade, valorUnitario }) =>
    ({ ...(produtoId !== undefined && { produtoId }), descricao, quantidade, valorUnitario }));
  return { ...a, atualizado, excluido: 0, itens };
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
export const sincronizar = (db, corpo) => sincronizarTabela(db, corpo,
  { tabela: 'pedidos', campo: 'pedidos', valida: alteracaoValida, normaliza: normalizar, gravar: GRAVAR, paraApp });
