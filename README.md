# Pedidos - Bebel Melo

Controle de pedidos para uma pequena confeitaria artesanal. O app roda no navegador do celular ou do computador. Pode funcionar sozinho, guardando os pedidos só no aparelho, ou com um banco de dados SQLite compartilhado entre os aparelhos.

## Como usar

**Com banco de dados compartilhado:** publique o servidor uma vez (veja [Publicar com banco de dados](#publicar-com-banco-de-dados)) e abra o endereço dele em cada aparelho.

**Sem servidor, em um aparelho só:**

1. Baixe o projeto completo, mantendo a estrutura de pastas.
2. Abra o arquivo `index.html` no navegador, fora do modo anônimo.

## Funcionalidades

### Painel inicial

- Resumo com os cartões **Para hoje**, **Em aberto** e **A receber**.
- "A receber" não soma orçamentos, que aparecem à parte.
- Alerta vermelho com a quantidade de pedidos atrasados; toque nele para ir até eles.

### Produtos

- O botão **Produtos**, no topo, abre o cadastro, com busca. Cada produto tem nome, preço e, se quiser, categoria, tamanho e descrição. A lista é separada por categoria.
- No pedido e na mensagem ao cliente, o produto aparece com o tamanho, como “Sequilho de cebola 500 g”. O tamanho “Unidade” não aparece, e a descrição só entra quando dois produtos têm o mesmo nome e tamanho.
- Não pode haver dois produtos disponíveis com o mesmo nome, tamanho e descrição.
- Produto não é apagado: desmarque **Disponível para novos pedidos** para tirá-lo da escolha. Os pedidos antigos continuam mostrando o item.

### Clientes

- O botão **Clientes**, no topo, abre o cadastro, com busca por nome ou telefone. Cada cliente tem nome, telefone e observação; nome e telefone são obrigatórios.
- Não pode haver dois clientes com o mesmo nome e telefone.
- Excluir um cliente apaga os dados dele do cadastro em todos os aparelhos. Os pedidos dele não mudam.

### Novo pedido

- Atalhos para escolher a entrega (Hoje, Amanhã) e o sinal (metade ou total).
- São obrigatórios: nome, telefone, data e hora da entrega e pelo menos um item.
- O campo do nome busca no cadastro de clientes, por nome ou telefone. Ao escolher, o telefone é preenchido e a observação do cadastro aparece no formulário.
- Cliente que não está no cadastro também pode ser digitado; **Salvar no cadastro de clientes** o guarda sem sair do pedido.
- O pedido guarda o nome e o telefone do dia: mudar o cliente depois não altera pedidos já feitos.
- Cada item é escolhido no cadastro de produtos, com busca pelo nome. O preço vem do cadastro e pode ser mudado só naquele pedido, para desconto ou cortesia (digite 0).
- Em cada item, o campo **Categoria** filtra a lista de produtos. Quem busca direto pelo nome não precisa preenchê-lo: ao escolher o produto, a categoria dele aparece. Trocar a categoria limpa o produto que não é dela.
- O pedido guarda o nome e o preço do dia: mudar o produto depois não altera pedidos já feitos.
- Pedidos feitos antes do cadastro de produtos continuam com os itens como estavam.
- O total e o restante são calculados automaticamente.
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

**Com o servidor**, os pedidos, os produtos e os clientes ficam em um banco SQLite no Cloudflare D1, e cada aparelho mantém uma cópia:

- Sem internet, o app abre e funciona normalmente depois do primeiro acesso. As alterações são enviadas quando a conexão volta.
- O botão no topo mostra a situação (Sincronizado, Sem conexão, quantos falta enviar); toque nele para sincronizar na hora.
- Se dois aparelhos alterarem o mesmo pedido, vale a alteração mais recente do pedido inteiro.
- O acesso é por uma senha única. **Sair deste aparelho** envia o que falta e apaga a cópia local; use em aparelhos emprestados.

**Sem o servidor** (arquivo aberto no computador ou GitHub Pages), os pedidos ficam no `localStorage`, **somente naquele navegador e naquele aparelho**. Limpar os dados do navegador apaga os pedidos.

- **Exportar Backup:** gera um arquivo `.json`, com pedidos, produtos e clientes, que também serve para levá-los a outro aparelho. Ao restaurar, os produtos e clientes do backup são sempre juntados aos existentes.
- **Restaurar Backup:** permite juntar com os pedidos existentes (vale a versão mais recente de cada um) ou substituir tudo. Ao juntar, pedidos excluídos neste aparelho não voltam; para recuperá-los, use substituir. Com o servidor, o resultado vale para todos os aparelhos.

Exporte backups com frequência.

## Publicar com banco de dados

### Publicação automática pelo GitHub

O Worker `pedidos-confeitaria` é publicado pelo Cloudflare a cada envio ao branch `dev`. A ligação fica em **Workers & Pages > pedidos-confeitaria > Settings > Builds**, com:

- **Root directory:** `servidor`
- **Deploy command:** `npx wrangler deploy`

Essa publicação não altera as tabelas. Se houver um arquivo novo em `servidor/migrations`, rode antes `npx wrangler d1 migrations apply DB --remote`.

A senha do app fica em **Settings > Variables and Secrets**, no segredo `SENHA_ACESSO`, com pelo menos 12 caracteres. Trocar a senha exige entrar de novo em todos os aparelhos.

### Publicação manual em outra conta

Precisa de uma conta gratuita no [Cloudflare](https://dash.cloudflare.com/sign-up) e do [Node.js](https://nodejs.org/) 22 ou mais recente. No terminal, dentro da pasta `servidor`:

1. `npm install`
2. `npx wrangler login` abre o navegador para autorizar o acesso à sua conta.
3. `npx wrangler d1 create confeitaria --location enam` cria o banco. Copie o `database_id` mostrado para o `wrangler.jsonc`. Se o comando oferecer alterar o arquivo, recuse.
4. `npx wrangler secret put SENHA_ACESSO` define a senha do app. Use pelo menos 12 caracteres, de preferência uma frase longa. Aceite criar o Worker, se for perguntado.
5. `npm run publicar` cria as tabelas, publica o app e mostra o endereço.

Para publicar uma versão nova, repita só o passo 5. Para trocar a senha, repita o passo 4: todos os aparelhos precisarão entrar de novo.

### Trazer os pedidos atuais

1. Em cada aparelho, abra o app antigo e use **Exportar Backup**.
2. No endereço novo, entre com a senha e use **Restaurar Backup** com cada arquivo, escolhendo **Juntar**.
3. Confira os pedidos e passe a usar só o endereço novo.

### Testar no computador

Em `servidor`, copie `.dev.vars.example` para `.dev.vars` e rode `npm run dev`. Os testes rodam com `npm test`.

### Recuperar o banco

O D1 permite voltar o banco a um momento dos últimos 7 dias no plano gratuito, com `npx wrangler d1 time-travel restore confeitaria --timestamp=<data e hora>`. Exportar backups continua recomendado.

## Estrutura do projeto

| Caminho | Função |
|---|---|
| `index.html` | Estrutura da tela |
| `js/armazenamento.js` | Validação e gravação dos pedidos |
| `js/interface.js` | Agenda, resumo e avisos |
| `js/formulario.js` | Cadastro e edição |
| `js/produtos.js`, `js/clientes.js` | Cadastros de produtos e de clientes |
| `js/telefone.js` | Máscara de telefone e mensagem do WhatsApp |
| `js/sincronizacao.js` | Troca de pedidos e cadastros com o servidor, entrar e sair |
| `sw.js` | Abre o app sem internet |
| `servidor/` | API (Cloudflare Worker), tabelas do banco e testes |
| `_headers`, `.assetsignore` | Segurança e arquivos publicados no Cloudflare |
| `js/backup.js` | Exportar e restaurar backup |
| `js/eventos.js`, `js/app.js` | Cliques, filtros e inicialização |
| `js/config.js`, `js/utilitarios.js`, `js/icones.js` | Status, datas, valores e ícones |
| `css/`, `fonts/`, `img/` | Visual, fontes e logo locais, para funcionar offline |

## Tecnologias

HTML, Tailwind CSS e JavaScript puro, com scripts clássicos para que o app abra com duplo clique. No servidor, Cloudflare Workers e D1 (SQLite).
