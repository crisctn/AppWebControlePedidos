-- Cadastro de clientes. "atualizado" em milissegundos desde 1970.
CREATE TABLE clientes (
  id         TEXT PRIMARY KEY,
  -- Ordem de chegada ao servidor, como nos pedidos.
  revisao    INTEGER NOT NULL,
  atualizado INTEGER NOT NULL,
  -- Cliente excluído vira só um marcador, sem dados pessoais, para sumir também dos outros aparelhos.
  excluido   INTEGER NOT NULL DEFAULT 0 CHECK (excluido IN (0, 1)),
  nome       TEXT NOT NULL DEFAULT '' CHECK (length(nome) <= 120),
  telefone   TEXT NOT NULL DEFAULT '' CHECK (length(telefone) <= 20),
  obs        TEXT NOT NULL DEFAULT '' CHECK (length(obs) <= 500),
  CHECK (excluido = 1 OR (nome <> '' AND telefone <> ''))
);
CREATE INDEX clientes_revisao ON clientes (revisao);
