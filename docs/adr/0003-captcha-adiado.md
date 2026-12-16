# Sem captcha no formulário de simulação até aparecer spam

Data: 15/12/2026 · Status: accepted

O formulário da landing é público, e cada envio cria um contato no CRM. Por enquanto, a proteção contra robôs é invisível ao lead: um campo-armadilha escondido, que só robô preenche, e um limite de envios por IP na rota da landing. Captcha acrescenta atrito para o dono de PME, que é quem precisa preencher, e o volume ainda não justifica.

## Consequences

- Gatilho para rever: contatos falsos aparecendo no funil "Leads do site" com alguma frequência, ou envios que passam pelo limite por IP.
- Opção preferida quando chegar a hora: Cloudflare Turnstile, que costuma não pedir nada a quem é humano. Ele exige chave de site no formulário e verificação do token na rota `/api/leads` da landing, antes de chamar o CRM.
