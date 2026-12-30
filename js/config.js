/* Constantes e tabela de status */
'use strict';

const CHAVE = 'confeitaria.pedidos.v1', CHAVE_BKP = 'confeitaria.ultimoBackup',
  CHAVE_EXCLUIDOS = 'confeitaria.excluidos.v1',
  CHAVE_SERVIDOR = 'confeitaria.servidor', CHAVE_SINC = 'confeitaria.sincronizacao.v1',
  CHAVE_PRODUTOS = 'confeitaria.produtos.v1', CHAVE_SINC_PRODUTOS = 'confeitaria.sincronizacao.produtos.v2',
  CHAVE_CLIENTES = 'confeitaria.clientes.v1', CHAVE_SINC_CLIENTES = 'confeitaria.sincronizacao.clientes.v1';
const STATUS = {
  orcamento: ['Orçamento', 'st-orcamento'],
  confirmado: ['Confirmado', 'st-confirmado'],
  producao: ['Em Produção', 'st-producao'],
  pronto: ['Pronto', 'st-pronto'],
  entregue: ['Entregue', 'st-entregue']
};
