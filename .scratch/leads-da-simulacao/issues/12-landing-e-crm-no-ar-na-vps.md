# 12: Landing e CRM no ar na VPS

Spec: `../spec.md` · ver também `../../../../CLAUDE.md` (mapa da pasta fidor), seção Hospedagem

**What to build:** a landing e o CRM rodam na VPS da Hostinger, ao lado do `lia-fig` (sistema principal, já em produção), cada um no seu subdomínio, atrás do proxy reverso, e o lead real chega ao CRM.

**Blocked by:** 05, 06, 08

**Status:** ready-for-human

- [ ] Domínios definidos com a equipe de hospedagem (proposta: landing em `fidor.com.br`/`www`, CRM em `crm.fidor.com.br`).
- [ ] Portas sem conflito com o `docker-compose.prod.yml` do `lia-fig`.
- [ ] Variáveis de ambiente da landing e do CRM configuradas, incluindo a URL pública do CRM no CRM.
- [ ] Domínio `fidor.com.br` verificado no Resend (SPF, DKIM) e e-mails saindo de `contato@fidor.com.br`.
- [ ] Webhook da Meta apontando para o domínio final do CRM.
- [ ] Teste ponta a ponta em produção: simulação enviada → contato e card no CRM → e-mails recebidos → mensagem no WhatsApp → boas-vindas.

## Comments

Kit para o Daniel e a equipe de hospedagem. Nada disto foi aplicado na VPS, no DNS, no Resend ou na Meta, e não houve deploy. Os critérios acima continuam abertos: este texto só prepara a execução.

A proposta de domínios, ainda a confirmar com a equipe, é a do `CLAUDE.md` (seção Hospedagem) e da etapa 6 da spec: landing em `fidor.com.br` e `www.fidor.com.br`, CRM em `crm.fidor.com.br`. O banco do CRM é Supabase hospedado, fora da VPS.

### 1. Portas

Conferido só em `lia-fig/docker-compose.prod.yml` (lido, não editado). O arquivo publica uma porta no host: `127.0.0.1:8080:80`, o frontend, e o comentário do cabeçalho manda o nginx do host fazer `proxy_pass` para ela. O Postgres não tem bloco `ports` (o 5432 fica na rede interna do compose). `PORT` 4175 (backend) e `PORT` 4174 (Lia) são variáveis de dentro dos containers, sem publicação no host. 3000 e 3001 não aparecem.

Proposta, a mesma divisão do QA local (CRM na 3000, landing na 3001):

| App | Escuta | Por quê |
|---|---|---|
| CRM | `127.0.0.1:3000` | Na VPS, sem Docker: `next start -H 127.0.0.1 -p 3000`. O `next start` sozinho escuta em `0.0.0.0`, não no loopback. Em Docker, publique `127.0.0.1:3000:3000`. O script `start` do `package.json` não muda: dentro do contêiner o processo precisa de `0.0.0.0` para o mapeamento de porta (`docs/docker.md`). |
| Landing | `127.0.0.1:3001` | `next start -H 127.0.0.1 -p 3001`, ou `127.0.0.1:3001:3001` no Docker. Sem `-p`, os dois apps nasceriam na 3000. Também não aparece no compose do lia-fig. |

As duas ficam só no loopback, como o `127.0.0.1:8080` do lia-fig. Sem `-H 127.0.0.1`, ou com a porta publicada em `0.0.0.0`, quem chama a 3001 direto manda um `X-Real-IP` inventado e contorna o limite por IP, e o CRM fica acessível sem TLS. O `-H` (ou o firewall liberando 3000 e 3001 só para o proxy) fecha isso. Quem abre a internet é o nginx do host, com TLS. A equipe confirma na VPS que nenhum outro processo já ocupa 3000 ou 3001: este arquivo não lista o resto da máquina.

### 2. Variáveis de ambiente

Sem valores. "Público" entra no bundle do navegador. "Servidor" fica só no processo.

**Landing** (`fidor-lps`). O padrão é o Resend: `EMAIL_DELIVERY` ausente, `resend`, ou qualquer valor que não seja `local`, tenta enviar pela rede (`src/lib/mailer-from-env.ts`). Sem `RESEND_API_KEY` o processo registra a falta da chave no log e a resposta ao lead segue. O modo local só liga com `EMAIL_DELIVERY=local`, e a pasta vem de `EMAIL_OUTBOX_DIR` (não há caminho fixo no código).

| Variável | Origem | Segredo | Em produção |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | este deploy | não (público) | `https://fidor.com.br`, sem barra no fim. Sem ela, o preview dos links usa `http://localhost:3000` (`src/app/layout.tsx`). |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | o número conectado no CRM | não (público) | Só dígitos, com DDI. Vazio esconde o botão e o link do e-mail. |
| `CRM_API_URL` | URL pública do CRM | não (servidor) | `https://crm.fidor.com.br`. O POST vai para `/api/v1/leads/simulations` (`src/lib/deliver-simulation.ts`). |
| `CRM_API_KEY` | CRM, Configurações → API keys, escopo `leads:write`, na conta da Fidor | sim | Bearer. Sem ela a rota recusa o envio. |
| `EMAIL_DELIVERY` | este deploy | não | Ausente já é Resend. `local` só no QA, com `EMAIL_OUTBOX_DIR`. |
| `RESEND_API_KEY` | painel do Resend | sim | Sem ela o log avisa e o lead ainda recebe a confirmação na tela. |
| `LEAD_EMAIL_FROM` | domínio verificado no Resend | não | `Fidor <contato@fidor.com.br>`, depois da verificação. Sem a variável o código usa `Fidor <onboarding@resend.dev>`. |
| `TEAM_NOTIFY_EMAILS` | caixas da equipe | não | Separadas por vírgula. |
| `EMAIL_OUTBOX_DIR` | só o QA local | não | Ausente em produção. |

`VERCEL_PROJECT_PRODUCTION_URL` o layout ainda lê, se `NEXT_PUBLIC_SITE_URL` faltar. Este deploy não é Vercel: deixe essa variável ausente e defina `NEXT_PUBLIC_SITE_URL`.

**CRM** (`fidor-wacrm`). Lista do `.env.example` mais o que o código da simulação lê. A URL do Supabase é a do projeto hospedado, não o banco local da 55321.

Obrigatórias para o processo subir:

| Variável | Origem | Segredo | Em produção |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | não (público) | URL do projeto hospedado. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | o mesmo lugar | não (público; a chave anon, protegida por RLS) | A anon. A service role não entra aqui. |
| `SUPABASE_SERVICE_ROLE_KEY` | o mesmo lugar | sim | Webhook, automações e a checagem da chave de API. Ignora o RLS. |
| `ENCRYPTION_KEY` | gerada no servidor (64 caracteres hex, 32 bytes) | sim | Cifra os tokens do WhatsApp. Trocar a chave deixa os tokens atuais ilegíveis: é preciso gravar de novo a configuração do WhatsApp. |
| `META_APP_SECRET` | Meta for Developers → App Settings → Basic | sim | HMAC de cada POST do webhook. Sem ela o webhook recusa todo POST. Vários apps da Meta: segredos separados por vírgula. |

Para este deploy, defina também:

| Variável | Origem | Segredo | Em produção |
|---|---|---|---|
| `NEXT_PUBLIC_SITE_URL` | este deploy | não (público) | `https://crm.fidor.com.br`, sem barra no fim. O link do contato no aviso à equipe sai daqui (`src/app/api/v1/leads/simulations/route.ts`). Também entra no sitemap e no preview. |
| `NEXT_PUBLIC_APP_LOCALE` | este deploy | não (público, gravado no build) | `pt`. Valor desconhecido cai em `en`. Mudou, faz o build de novo. |

Opcionais. O fluxo da simulação e das boas-vindas sobe sem elas:

| Variável | Origem | Segredo | Em produção |
|---|---|---|---|
| `ALLOWED_INVITE_HOSTS` | este deploy | não | Hosts dos convites, sem esquema. Com `NEXT_PUBLIC_SITE_URL` definido, o convite já usa essa URL. Se quiser a lista: `crm.fidor.com.br`. |
| `AUTOMATION_CRON_SECRET` | gerada no servidor | sim | Protege `GET /api/automations/cron` e `GET /api/flows/cron`. A boas-vindas do ticket 07 não usa etapa de espera, então o cron não entra nesse fluxo. Defina se a equipe for usar espera ou agendar o cron. |
| `META_APP_ID` | Meta → App Settings → Basic | não | Só para modelo com cabeçalho de imagem. O webhook e o texto de sessão não usam. |
| `META_API_VERSION` | este deploy | não | Ausente usa `v21.0`. |
| `WHATSAPP_TEMPLATES_DRY_RUN` | este deploy | não | Ausente. `true` ou `1` pula a chamada à Meta. |
| `AI_REQUEST_TIMEOUT_MS` | este deploy | não | Ausente usa 30000. A chave de IA fica na tela, cifrada com `ENCRYPTION_KEY`, e não é variável. |
| `AI_CONTEXT_MESSAGE_LIMIT` | este deploy | não | Ausente usa 20. |
| `AI_PROVIDER_ALLOWED_PRIVATE_HOSTS` | este deploy | não | Ausente. Só se a equipe apontar um modelo em rede privada. |

`ALLOWED_DEV_ORIGINS` vale só para o `next dev` (`next.config.ts`) e não muda o build de produção. Deixe ausente.

O token de acesso e o verify token do WhatsApp não são variáveis: ficam cifrados em `whatsapp_config`. O servidor MCP (`WACRM_BASE_URL`, `WACRM_API_KEY`, `WACRM_ENABLE_WRITES`, `WACRM_ENABLE_BROADCASTS`) é outro processo e não entra neste deploy.

### 3. Proxy reverso

O compose já descreve o bloco do lia-fig assim (cabeçalho do arquivo):

```
server { server_name fidor.hpw.app; ... location / { proxy_pass http://127.0.0.1:8080; ... } }
```

O mesmo formato, para os dois subdomínios, com TLS no nginx do host e o app só no loopback:

```
server { server_name fidor.com.br www.fidor.com.br; ... location / { proxy_pass http://127.0.0.1:3001; ... } }
server { server_name crm.fidor.com.br; ... location / { proxy_pass http://127.0.0.1:3000; ... } }
```

O bloco do `fidor.hpw.app` para o `127.0.0.1:8080` continua como está.

Na VPS, sem Docker, suba com `next start -H 127.0.0.1 -p 3000` (CRM) e `next start -H 127.0.0.1 -p 3001` (landing). Em Docker, publique `127.0.0.1:3000:3000` e `127.0.0.1:3001:3001`. O processo dentro do contêiner continua em `0.0.0.0`; o script `start` do `package.json` não ganha `-H`, porque o deploy descrito em `docs/docker.md` precisa escutar em todas as interfaces do contêiner. Não deixe 3000 nem 3001 abertas em `0.0.0.0`.

No `location` da landing, o limite por IP usa o endereço de quem conectou no nginx. O primeiro valor de `X-Forwarded-For` o cliente inventa; com `proxy_add_x_forwarded_for` o nginx só acrescenta o endereço real no fim. A landing lê `X-Real-IP` quando o proxy o sobrescreve, e sem esse cabeçalho usa o último salto de `X-Forwarded-For` (`src/lib/ip-rate-limit.ts`).

```
proxy_set_header X-Real-IP $remote_addr;
proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
```

`X-Real-IP` tem de ser `$remote_addr` (substituir, não acrescentar).

### 4. Resend e Meta

Resend, na ordem. Quem executa é a equipe; este kit não altera DNS.

1. No painel do Resend, adicionar e verificar o domínio `fidor.com.br`.
2. Publicar, no DNS de `fidor.com.br` (o host o time descobre; a spec deixa isso em aberto), os registros de SPF e de DKIM que o próprio painel mostrar.
3. Com o domínio verificado, `LEAD_EMAIL_FROM` = `Fidor <contato@fidor.com.br>`.
4. `EMAIL_DELIVERY=resend` e `RESEND_API_KEY` da conta.
5. Enquanto o remetente for `onboarding@resend.dev`, o Resend só entrega para o e-mail da própria conta. Outro destinatário responde 403 (ticket 08, conferido em 15/12/2026). Esse remetente não serve para o teste de produção.

Meta. A URL muda se o domínio do CRM mudar (etapa 6 da spec).

1. Callback: `https://crm.fidor.com.br/api/whatsapp/webhook`.
2. O verify token é o gravado na configuração de WhatsApp do CRM. O GET compara `hub.verify_token` com o valor decifrado de `whatsapp_config.verify_token` (`src/app/api/whatsapp/webhook/route.ts`). Não há variável de ambiente para ele.
3. `META_APP_SECRET` é o segredo desse app. Assinatura diferente faz o POST ser recusado.
4. Assinar o campo de mensagens, para a palavra `simula` chegar na automação.

### 5. Ordem do teste ponta a ponta

Pré-requisitos, antes do primeiro envio: TLS nos três nomes; variáveis da seção 2; Resend verificado com um envio de prova saindo de `contato@fidor.com.br`; webhook da Meta verificado na URL final; número do WhatsApp conectado no CRM, o mesmo de `NEXT_PUBLIC_WHATSAPP_NUMBER`; chave `leads:write` na conta da Fidor; automação do ticket 07 ativa, com a etiqueta `boas-vindas-simulacao`.

1. Enviar uma simulação real em `https://fidor.com.br` (o `www` abre a mesma landing).
2. No CRM: contato com a etiqueta `lead-site` e um negócio aberto na primeira etapa do funil "Leads do site", com código `FD-…`.
3. A caixa do lead recebe a confirmação, e as caixas de `TEAM_NOTIFY_EMAILS` recebem o aviso. Os dois saem de `contato@fidor.com.br`. O link do contato no aviso abre `https://crm.fidor.com.br/contacts?contact=…`.
4. Na tela de confirmação, "Continuar no WhatsApp" abre a conversa. A mensagem contém `simula` e o código.
5. Essa mensagem chega no CRM. A automação responde uma vez e aplica `boas-vindas-simulacao`.
6. Uma segunda mensagem com `simula` não recebe outra resposta. Uma mensagem sem `simula` também não.

Este teste não foi executado.
