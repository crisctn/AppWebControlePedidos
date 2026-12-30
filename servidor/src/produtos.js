/* Validação e sincronização do cadastro de produtos */
import { inteiro, sincronizarTabela, texto } from './colecao.js';

const MAX_DESCRICAO = 200;
// Aparelho com a versão anterior do app não envia estes campos.
const OPCIONAIS = { categoria: 60, tamanho: 40, detalhes: 500 };

// Mesmos campos que js/produtos.js produz no app.
const produtoValido = p => texto(p.descricao) && p.descricao.trim() !== '' && p.descricao.trim().length <= MAX_DESCRICAO
  && inteiro(p.preco) && typeof p.ativo === 'boolean'
  && Object.entries(OPCIONAIS).every(([campo, max]) => p[campo] === undefined || (texto(p[campo]) && p[campo].trim().length <= max));

const normalizar = ({ id, descricao, categoria, tamanho, detalhes, preco, ativo }, atualizado) => ({
  id, atualizado, descricao: descricao.trim(), categoria: categoria?.trim(), tamanho: tamanho?.trim(), detalhes: detalhes?.trim(),
  preco, ativo: ativo ? 1 : 0
});

// Campo opcional que não veio mantém o que o banco já tem.
const opcional = campo => `COALESCE(value ->> '${campo}', (SELECT ${campo} FROM produtos WHERE id = value ->> 'id'), '')`;

// Uma única instrução para o lote todo; vence a alteração mais recente de cada produto.
const GRAVAR = `
  INSERT INTO produtos (id, revisao, atualizado, descricao, categoria, tamanho, detalhes, preco, ativo)
  SELECT value ->> 'id', (SELECT COALESCE(MAX(revisao), 0) FROM produtos) + key + 1, value ->> 'atualizado',
    value ->> 'descricao', ${opcional('categoria')}, ${opcional('tamanho')}, ${opcional('detalhes')}, value ->> 'preco', value ->> 'ativo'
  FROM json_each(?1) WHERE true
  ON CONFLICT (id) DO UPDATE SET
    revisao = excluded.revisao, atualizado = excluded.atualizado, descricao = excluded.descricao,
    categoria = excluded.categoria, tamanho = excluded.tamanho, detalhes = excluded.detalhes,
    preco = excluded.preco, ativo = excluded.ativo
  WHERE excluded.atualizado > produtos.atualizado`;

const paraApp = l => ({
  id: l.id, atualizado: l.atualizado, descricao: l.descricao, categoria: l.categoria, tamanho: l.tamanho, detalhes: l.detalhes,
  preco: l.preco, ativo: l.ativo === 1
});

export const sincronizarProdutos = (db, corpo) => sincronizarTabela(db, corpo,
  { tabela: 'produtos', campo: 'produtos', valida: produtoValido, normaliza: normalizar, gravar: GRAVAR, paraApp });
