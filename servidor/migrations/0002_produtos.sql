-- Cadastro de produtos. Preço em centavos; "atualizado" em milissegundos desde 1970.
-- Produto não é apagado: desativado, sai da escolha de novos pedidos e os antigos seguem com a descrição e o preço do dia.
CREATE TABLE produtos (
  id         TEXT PRIMARY KEY,
  -- Ordem de chegada ao servidor, como nos pedidos.
  revisao    INTEGER NOT NULL,
  atualizado INTEGER NOT NULL,
  descricao  TEXT NOT NULL CHECK (length(descricao) BETWEEN 1 AND 200),
  preco      INTEGER NOT NULL CHECK (preco >= 0),
  ativo      INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1))
);
CREATE INDEX produtos_revisao ON produtos (revisao);
