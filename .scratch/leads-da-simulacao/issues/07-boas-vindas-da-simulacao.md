# 07: Boas-vindas da simulação configuradas

Spec: `../spec.md`

**What to build:** quando o lead escreve no WhatsApp sobre a simulação, recebe uma resposta automática uma única vez. O agente redige o texto seguindo as regras de texto para o lead (`fidor-lps/AGENTS.md`, "Contexto do negócio") e grava o rascunho abaixo, em "Comments". O Daniel aprova e configura na tela de automações do CRM. Sem código.

**Blocked by:** None (can start immediately).

**Status:** ready-for-human

- [x] Rascunho do texto gravado neste arquivo e aprovado pelo Daniel.
- [ ] Automação: gatilho por palavra-chave, contém `simula`, sem diferenciar maiúsculas. Condição: contato **sem** a etiqueta `boas-vindas-simulacao`. Ações: enviar o texto aprovado e aplicar a etiqueta.
- [ ] Teste manual: mensagem com "simulação" ou "simulacao" recebe a resposta. A segunda mensagem não recebe. Mensagem sem "simula" não recebe.
- [ ] Chave de API com escopo `leads:write` criada na conta da Fidor e guardada para a variável de ambiente da landing (depende do ticket 01 estar no ar).

## Comments

Rascunho para o Daniel. Não ativar antes da aprovação. Sem valores, sem prazo de 48h e sem tratar o Fôlego como direito de quem enviou o pedido.

Texto da mensagem (etapa Enviar mensagem):

Olá. Recebemos sua mensagem sobre a simulação.

A equipe da Fidor calcula à mão e responde neste WhatsApp. Nada é aprovado automaticamente. O Fôlego não é concedido junto com o pedido: ele depende de análise e de aprovação.

Pode responder aqui se quiser completar alguma informação. O código que você enviou ajuda a achar o pedido.

Como configurar, na conta da Fidor, depois de aprovar o texto. A tela está em Automações (`/automations`). Não use um modelo pronto: o botão é "Criar automação".

1. Crie a etiqueta antes. Configurações → Campos e tags → Tags. Nome exatamente `boas-vindas-simulacao`. Não reutilize `lead-site`: essa outra etiqueta marca a origem do lead, não a resposta automática.
2. Abra a automação nova. No título, "Boas-vindas da simulação". Deixe o interruptor Ativa desligado até o fim.
3. No cartão Gatilho, Tipo de gatilho: "Palavra-chave". Em Palavras-chave, escreva só `simula` e saia do campo (ou Enter): a lista só grava ao sair. Tipo de correspondência: "Contém". Não use "Palavra inteira" nem "Exata": "simulação" e "simulacao" contêm `simula`, mas não são a palavra isolada nem a mensagem inteira. A tela não tem opção de maiúsculas; o motor ignora maiúsculas quando essa opção não está gravada.
4. No mais (+) do fluxo, "Adicionar etapa" → "Condição (Se/Senão)". Critério: "Presença de tag". Operando: o id (UUID) da etiqueta, não o nome. A tela de tags não mostra esse id. No CRM local ele está na tabela `tags`, coluna `id`, na linha `boas-vindas-simulacao` (Studio na porta 55323). Se o Operando ficar vazio ou errado, a condição dá falso e a mensagem sai toda vez.
5. Coluna Sim (a etiqueta já está no contato): não coloque etapa nenhuma. A segunda mensagem com "simula" para aqui.
6. Coluna Não, nesta ordem: "Enviar mensagem" com o texto acima, depois "Adicionar tag" e escolha `boas-vindas-simulacao` no menu (aqui o menu é pelo nome). Não ponha essas etapas depois da condição, no fluxo de cima: elas rodariam também para quem já tem a etiqueta. Use "Enviar mensagem", não "Enviar modelo": o lead acabou de escrever, então a conversa está na janela de 24h.
7. Ligue Ativa e clique em "Salvar rascunho". Na edição seguinte o botão passa a se chamar "Salvar".

Teste manual, com a automação ativa, de um WhatsApp de verdade:

- Mensagem com "simulação" ou "simulacao" recebe o texto uma vez, e o contato ganha a etiqueta.
- Uma segunda mensagem com "simula" não recebe de novo.
- Uma mensagem sem "simula" não recebe.

A chave de API `leads:write` continua no critério do ticket e não faz parte deste rascunho.

Configuração da conta (decisão D5, 15/12/2026): antes de começar a receber leads, troque a moeda da conta da Fidor para BRL em Configurações. Contas novas nascem em USD, e os cards do funil "Leads do site" mostram a moeda da conta. O painel "Simulações" já mostra sempre R$.

**Texto aprovado (decisão D6, 15/12/2026), substitui o rascunho acima** na etapa "Enviar mensagem":

> Olá! Nossa equipe já está analisando sua simulação e em breve entra em contato com você.

Sem o nome do lead: a automação só interpola `message.text` e `vars.*` (`src/lib/automations/engine.ts`), e o Daniel escolheu ficar sem nome por enquanto. A configuração na tela, o teste manual e a chave `leads:write` continuam com o Daniel.
