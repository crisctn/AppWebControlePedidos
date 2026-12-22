-- Valores em centavos; "atualizado" e "expira" em milissegundos desde 1970.
CREATE TABLE pedidos (
  id            TEXT PRIMARY KEY,
  -- Ordem de chegada ao servidor: cada aparelho pede só o que veio depois da última que conhece.
  revisao       INTEGER NOT NULL,
  atualizado    INTEGER NOT NULL,
  -- Pedido excluído vira só um marcador, sem dados do cliente, para sumir também dos outros aparelhos.
  excluido      INTEGER NOT NULL DEFAULT 0 CHECK (excluido IN (0, 1)),
  nome          TEXT NOT NULL DEFAULT '',
  telefone      TEXT NOT NULL DEFAULT '',
  data          TEXT NOT NULL DEFAULT '',
  hora          TEXT NOT NULL DEFAULT '',
  itens         TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(itens)),
  obs           TEXT NOT NULL DEFAULT '',
  total         INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  sinal         INTEGER NOT NULL DEFAULT 0 CHECK (sinal >= 0),
  data_sinal    TEXT NOT NULL DEFAULT '',
  recebido      INTEGER NOT NULL DEFAULT 0 CHECK (recebido >= 0),
  data_recebido TEXT NOT NULL DEFAULT '',
  forma         TEXT NOT NULL DEFAULT 'retirada' CHECK (forma IN ('retirada', 'entrega')),
  endereco      TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'orcamento'
                CHECK (status IN ('orcamento', 'confirmado', 'producao', 'pronto', 'entregue'))
);
CREATE INDEX pedidos_revisao ON pedidos (revisao);

-- Guarda só o resumo criptográfico do token; o token fica no cookie do aparelho.
CREATE TABLE sessoes (
  resumo TEXT PRIMARY KEY,
  expira INTEGER NOT NULL
);

CREATE TABLE tentativas_login (
  origem TEXT PRIMARY KEY,
  falhas INTEGER NOT NULL,
  inicio INTEGER NOT NULL
);
