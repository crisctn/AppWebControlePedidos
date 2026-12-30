/* Validação e sincronização do cadastro de clientes */
import { sincronizarTabela, texto } from './colecao.js';

const MAX = { nome: 120, telefone: 20, obs: 500 };

// Mesmos campos que js/clientes.js produz no app.
const clienteValido = c => c.excluido === true
  || (Object.entries(MAX).every(([campo, max]) => texto(c[campo]) && c[campo].trim().length <= max) && c.nome.trim() !== '' && c.telefone.trim() !== '');

// Excluir apaga os dados pessoais, mesmo que o aparelho os tenha enviado.
const normalizar = ({ id, excluido, nome, telefone, obs }, atualizado) => excluido === true
  ? { id, atualizado, excluido: 1, nome: '', telefone: '', obs: '' }
  : { id, atualizado, excluido: 0, nome: nome.trim(), telefone: telefone.trim(), obs: obs.trim() };

// Uma única instrução para o lote todo; vence a alteração mais recente de cada cliente.
const GRAVAR = `
  INSERT INTO clientes (id, revisao, atualizado, excluido, nome, telefone, obs)
  SELECT value ->> 'id', (SELECT COALESCE(MAX(revisao), 0) FROM clientes) + key + 1, value ->> 'atualizado',
    value ->> 'excluido', value ->> 'nome', value ->> 'telefone', value ->> 'obs'
  FROM json_each(?1) WHERE true
  ON CONFLICT (id) DO UPDATE SET
    revisao = excluded.revisao, atualizado = excluded.atualizado, excluido = excluded.excluido,
    nome = excluded.nome, telefone = excluded.telefone, obs = excluded.obs
  WHERE excluded.atualizado > clientes.atualizado`;

const paraApp = l => ({ id: l.id, atualizado: l.atualizado, nome: l.nome, telefone: l.telefone, obs: l.obs, excluido: l.excluido === 1 });

export const sincronizarClientes = (db, corpo) => sincronizarTabela(db, corpo,
  { tabela: 'clientes', campo: 'clientes', valida: clienteValido, normaliza: normalizar, gravar: GRAVAR, paraApp });
