# Spec · Leads da simulação: landing → CRM

Data: 15/12/2026 · Decisões: [ADR-0001](../../docs/adr/0001-landing-entrega-leads-ao-crm.md), [ADR-0002](../../docs/adr/0002-calculo-da-simulacao-adiado.md), [ADR-0003](../../docs/adr/0003-captcha-adiado.md) · Termos: [GLOSSARY.md](../../GLOSSARY.md)

Repositórios: `fidor-lps` (landing) e `fidor-wacrm` (este CRM).

## Objetivo

Todo lead que envia a simulação na landing aparece no CRM com os dados que preencheu, num funil, pronto para a equipe chamar no WhatsApp. O lead é levado a escrever primeiro, para a conversa não custar template.

## Fora do escopo

- **Cálculo do benefício**, para o lead ou para a equipe (ADR-0002).
- **Captcha** (ADR-0003).
- **Avisos por Slack, Telegram ou WhatsApp**: só o e-mail entra agora, mas o código fica pronto para trocar de canal.
- **Distribuição automática de leads** entre atendentes.
- **Fila com novas tentativas** quando o CRM falha.

## Fluxo

1. O lead preenche as despesas, o nome, a empresa, o e-mail e o WhatsApp (obrigatório) e envia.
2. A rota `/api/leads` da landing valida os dados. Ela descarta robôs (campo-armadilha), aplica o limite por IP e chama `POST {CRM_API_URL}/api/v1/leads/simulations`.
3. **O CRM registra o lead:**
   - encontra ou cria o contato pelo telefone (E.164) e aplica a etiqueta `lead-site`;
   - grava a simulação e as despesas, com um código novo;
   - se o contato não tem negócio aberto no funil "Leads do site", cria um na primeira etapa;
   - responde à landing com o código, o link do contato e se o lead é novo ou já existia.
4. **A landing manda dois e-mails pelo Resend:** a confirmação ao lead e o aviso à equipe ("lead novo" ou "lead existente mandou nova simulação", com o link do contato).
5. **O lead vê a confirmação**, sem valores, com o botão "Continuar no WhatsApp": `https://wa.me/{número}?text=…`, mensagem pronta com o código.
6. **Quando o lead escreve no WhatsApp:** a automação de boas-vindas dispara se a mensagem contém "simula" e o contato não tem a etiqueta `boas-vindas-simulacao`. Ela responde e aplica a etiqueta.
7. **A equipe trabalha o lead:** acompanha pelo funil e pelo painel "Simulações" do contato, faz a simulação à mão e responde na conversa.

**Se o passo 3 falhar** (erro, timeout ou resposta diferente de 2xx), a landing manda à equipe um e-mail com todos os dados, envia a confirmação ao lead e mostra a confirmação na tela, com o botão de WhatsApp sem código.

## Etapas de implementação

Cada etapa pode ser entregue e testada sozinha. A ordem sugerida segue as dependências.

### Etapa 1 · CRM: tabelas (migração `070_…`)

- **`lead_simulations`:**
  - identificação: `id`, `account_id`, `contact_id`, `deal_id` (nulo se não abriu negócio) e `code`, único por conta;
  - contato como o lead digitou: `contact_name`, `company`, `email`, `phone`;
  - origem: `utm_source`, `utm_medium`, `utm_campaign`, `utm_term`, `utm_content`, `referrer` e `landing_path`;
  - datas: `submitted_at` e `created_at`.
- **`lead_simulation_expenses`:** `id`, `simulation_id`, `position`, `category`, `supplier`, `renewal`, `periodicity`, `value_cents` e `installments` (nulo se não parcelado).
- **`lead_settings`:** `account_id` (PK) e `pipeline_id`, o funil "Leads do site" da conta.
- **RLS:** membros da conta leem, e só o service role escreve, seguindo o padrão das tabelas existentes.
- **Teste:** a migração roda limpa em `supabase db reset --local`. Os testes de RLS seguem o padrão do repositório.

### Etapa 2 · CRM: rota `POST /api/v1/leads/simulations`

- **Novo escopo `leads:write`** em `src/lib/api-keys/scopes.ts`, com descrição em pt e en.
- **Código em `src/lib/leads/`.** O handler em `src/app/api/v1/leads/simulations/route.ts` reaproveita `requireApiKey` e `findOrCreateContact`.
- **Validação do payload**, no mesmo formato que a landing envia:
  - `expenses[]` com pelo menos 1 item;
  - `name`, `company` e `email`;
  - `phone` em dígitos nacionais com DDD, convertido para `+55…`;
  - `utm` e `referrer`, opcionais.
- **Código da simulação:** `FD-` mais 4 caracteres de um alfabeto sem ambíguos (sem 0/O e 1/I). Em colisão, gera outro.
- **Funil:** se a conta não tem `lead_settings`, cria o funil "Leads do site" com as etapas Novo → Simulação em cálculo → Simulação enviada → Documentos solicitados → Análise e proposta → Cliente → Perdido e grava o id. Depois disso, as etapas são da equipe: a rota usa sempre a primeira etapa por posição.
- **Negócio aberto:** o contato tem um negócio com `status` aberto nesse funil. Se tiver, liga a simulação a ele e não cria outro.
- **Resposta:** `201` com `{ code, simulationId, contactId, contactUrl, isNewContact, dealId }`.
- **Testes (vitest):** contato novo, contato existente com negócio aberto, contato existente sem negócio, telefone inválido, chave sem escopo, colisão de código.

### Etapa 3 · CRM: telas

- **Painel "Simulações"**, componente em `src/components/leads/`. Ele entra com uma linha em `contact-detail-view.tsx` e uma em `inbox/contact-sidebar.tsx`.
  - Lista as simulações do contato, da mais nova para a mais antiga, com código, data, tabela de despesas, contato digitado e origem.
  - Na inbox, também mostra as simulações cujo código aparece nas mensagens da conversa. Isso cobre o lead que escreve de outro número.
- **Busca por código:** uma rota `/leads/[code]` que redireciona ao contato da simulação.
- **Textos** nos arquivos de `messages/`, em pt e en.

### Etapa 4 · CRM: configuração (sem código)

- **Chave de API:** criar na conta da Fidor, com escopo `leads:write`, em Configurações → Chaves de API.
- **Automação "Boas-vindas da simulação":**
  - gatilho por palavra-chave, contém `simula`, sem diferenciar maiúsculas;
  - condição: o contato **não tem** a etiqueta `boas-vindas-simulacao`;
  - ações: enviar o texto aprovado e aplicar a etiqueta.
- **Texto das boas-vindas:** Claude redige seguindo `fidor-lps/AGENTS.md`, e o Daniel aprova antes de ativar.

### Etapa 5 · Landing (`fidor-lps`)

- **Formulário:**
  - telefone obrigatório, com o rótulo "WhatsApp (com DDD)";
  - campo-armadilha escondido (não vai ao CRM; se vier preenchido, a rota finge sucesso);
  - UTMs e referrer guardados no `sessionStorage` na primeira visita e enviados junto.
- **Rota `/api/leads`:**
  - limite em memória por IP (a VPS roda uma instância);
  - chamada ao CRM com timeout;
  - e-mails pelo Resend, atrás de uma interface `notifyTeam(event)` para o canal poder mudar depois;
  - fallback por e-mail se o CRM falhar.
- **Tela pós-envio:** a tela de resultado e as funções de cálculo saem (ADR-0002). No lugar entra a confirmação, com o botão de WhatsApp e o aviso do e-mail.
- **Política de privacidade:** passa a dizer que os dados vão para o CRM da Fidor e podem ser usados para contato por WhatsApp e e-mail. Também cita os operadores Supabase, Meta e Resend. Claude redige, e a equipe aprova.
- **Textos a aprovar:** a confirmação na tela, a mensagem pronta do WhatsApp, o e-mail ao lead e o e-mail à equipe.
- **Variáveis de ambiente:** `CRM_API_URL`, `CRM_API_KEY`, `RESEND_API_KEY`, `LEAD_EMAIL_FROM`, `TEAM_NOTIFY_EMAILS` e `NEXT_PUBLIC_WHATSAPP_NUMBER`.

### Etapa 6 · Hospedagem (com a equipe da VPS)

- **Proposta de domínios:** landing em `fidor.com.br` e `www`, CRM em `crm.fidor.com.br`. O domínio do sistema principal fica com a equipe de hospedagem.
- **Portas:** os dois apps sobem na 3000 por padrão, então cada um precisa de porta própria atrás do proxy reverso. O banco do CRM é Supabase hospedado e não roda na VPS.
- **Resend:** registros DNS do domínio `fidor.com.br` (SPF, DKIM), que dependem de onde está o DNS.
- **`NEXT_PUBLIC_SITE_URL` do CRM** aponta para o domínio final. A URL do webhook da Meta muda se o domínio do CRM mudar.

## Pendências externas

- Confirmar o Resend com o time e descobrir onde está o DNS de `fidor.com.br`.
- Definir domínios e portas com a equipe de hospedagem.
- Aprovar os textos: boas-vindas, confirmação, e-mails e política de privacidade.
