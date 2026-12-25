/* Validação e sincronização do cadastro de produtos */
import { inteiro, sincronizarTabela, texto } from './colecao.js';

const MAX_DESCRICAO = 200;

// Mesmos campos que js/produtos.js produz no app.
const produtoValido = p => texto(p.descricao) && p.descricao.trim() !== '' && p.descricao.trim().length <= MAX_DESCRICAO
  && inteiro(p.preco) && typeof p.ativo === 'boolean';

const normalizar = ({ id, descricao, preco, ativo }, atualizado) => ({ id, atualizado, descricao: descricao.trim(), preco, ativo: ativo ? 1 : 0 });

// Uma única instrução para o lote todo; vence a alteração mais recente de cada produto.
const GRAVAR = `
  INSERT INTO produtos (id, revisao, atualizado, descricao, preco, ativo)
  SELECT value ->> 'id', (SELECT COALESCE(MAX(revisao), 0) FROM produtos) + key + 1, value ->> 'atualizado',
    value ->> 'descricao', value ->> 'preco', value ->> 'ativo'
  FROM json_each(?1) WHERE true
  ON CONFLICT (id) DO UPDATE SET
    revisao = excluded.revisao, atualizado = excluded.atualizado, descricao = excluded.descricao,
    preco = excluded.preco, ativo = excluded.ativo
  WHERE excluded.atualizado > produtos.atualizado`;

const paraApp = l => ({ id: l.id, atualizado: l.atualizado, descricao: l.descricao, preco: l.preco, ativo: l.ativo === 1 });

export const sincronizarProdutos = (db, corpo) => sincronizarTabela(db, corpo,
  { tabela: 'produtos', campo: 'produtos', valida: produtoValido, normaliza: normalizar, gravar: GRAVAR, paraApp });
