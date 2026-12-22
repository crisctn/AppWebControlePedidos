# Pedidos da Confeitaria

Controle de pedidos para uma pequena confeitaria artesanal. O app roda no navegador do celular ou do computador, sem servidor nem cadastro.

## Como usar

1. Baixe o projeto completo, mantendo a estrutura de pastas.
2. Abra o arquivo `index.html` no navegador, fora do modo anônimo.

## Funcionalidades

### Painel inicial

- Resumo com os cartões **Para hoje**, **Em aberto** e **A receber**.
- "A receber" não soma orçamentos, que aparecem à parte.
- Alerta vermelho com a quantidade de pedidos atrasados; toque nele para ir até eles.

### Novo pedido

- Atalhos para escolher a entrega (Hoje, Amanhã) e o sinal (metade ou total).
- São obrigatórios: nome, telefone, data e hora da entrega e pelo menos um item com descrição.
- Cada item tem quantidade e valor unitário. O total e o restante são calculados automaticamente.
- O valor unitário é obrigatório. Para um item de cortesia, digite 0.
- O sinal não pode ser maior que o total.
- Ao informar o sinal, é possível registrar a data do pagamento, que aparece no pedido e na mensagem do WhatsApp.
- Na forma **Entrega**, o endereço é obrigatório.

### Agenda

- Pedidos atrasados no topo, depois agrupados por dia, com o horário em destaque; os entregues ficam no fim.
- Filtros: Todos, Hoje, Amanhã, Em aberto e Entregues.
- Busca por nome (ignorando acentos) ou telefone.

### Ações em cada pedido

Toque no pedido para abrir as opções:

- **Próxima etapa:** um botão avança o pedido (confirmar, produzir, pronto, entregue).
- **Desfazer:** disponível por alguns segundos após mudar o status, quitar ou excluir.
- **Status:** Orçamento, Confirmado, Em Produção, Pronto e Entregue.
- **WhatsApp:** abre uma mensagem pronta com itens, data, valores e um texto conforme o status. O envio é manual e precisa de internet.
- **Quitar:** registra o recebimento do restante e a data, sem alterar o sinal (não aparece em orçamentos). **Desfazer quitação** reverte o registro a qualquer momento.
- **Editar:** altera o pedido. A exclusão fica dentro da edição.

## Dados e backup

Os pedidos ficam salvos no `localStorage`, **somente naquele navegador e naquele aparelho**. Não há sincronização entre aparelhos, e limpar os dados do navegador apaga os pedidos.

- **Exportar Backup:** gera um arquivo `.json`, que também serve para levar os pedidos a outro aparelho.
- **Restaurar Backup:** permite juntar com os pedidos existentes (vale a versão mais recente de cada um) ou substituir tudo. Ao juntar, pedidos excluídos neste aparelho não voltam; para recuperá-los, use substituir.

Exporte backups com frequência.

## Estrutura do projeto

| Caminho | Função |
|---|---|
| `index.html` | Estrutura da tela |
| `js/armazenamento.js` | Validação e gravação dos pedidos |
| `js/interface.js` | Agenda, resumo e avisos |
| `js/formulario.js` | Cadastro e edição |
| `js/telefone.js` | Máscara de telefone e mensagem do WhatsApp |
| `js/backup.js` | Exportar e restaurar backup |
| `js/eventos.js`, `js/app.js` | Cliques, filtros e inicialização |
| `js/config.js`, `js/utilitarios.js`, `js/icones.js` | Status, datas, valores e ícones |
| `css/`, `fonts/` | Visual e fontes locais, para funcionar offline |

## Tecnologias

HTML, Tailwind CSS e JavaScript puro, com scripts clássicos para que o app abra com duplo clique.

## Evolução prevista

Manter o banco de dados separado do navegador, como em SQLite.
