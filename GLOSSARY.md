# Fidor CRM

CRM de WhatsApp da Fidor (fork do wacrm). Recebe os leads da landing e acompanha a conversa com cada um até virar cliente.

## Leads do site

**Lead**:
Empresa que pediu uma simulação na landing e ainda não é cliente. No CRM, é um contato com pelo menos uma simulação.
_Avoid_: prospect, oportunidade

**Simulação**:
Pedido feito pelo lead na landing: a lista de despesas de seguros e benefícios que ele quer que a Fidor analise, com os dados de contato. É o dado cru, sem cálculo; a análise é feita pela equipe.
_Avoid_: cotação, orçamento, proposta

**Despesa**:
Um item da simulação: tipo (categoria), fornecedor, valor, periodicidade e próxima renovação.
_Avoid_: gasto, conta

**Código da simulação**:
Identificador curto de uma simulação (ex.: `FD-7K2Q`), que o lead manda no WhatsApp para a equipe achar o pedido.
_Avoid_: protocolo, ticket

**Funil Leads do site**:
Funil do CRM onde cada lead vira um negócio, da chegada da simulação até virar cliente ou ser perdido. As etapas são editadas pela equipe.
_Avoid_: pipeline de vendas, kanban

**Boas-vindas da simulação**:
Resposta automática que o lead recebe no WhatsApp quando escreve sobre a simulação, uma única vez por contato.
_Avoid_: auto-resposta, mensagem automática

**Proposta**:
Resultado da análise real da equipe, feita com os documentos do lead. Diferente da simulação, que é só o pedido.
_Avoid_: simulação, orçamento
