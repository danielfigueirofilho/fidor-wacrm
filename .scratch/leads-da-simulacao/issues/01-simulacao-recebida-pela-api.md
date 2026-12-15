# 01: Simulação recebida pela API vira contato com simulação

Spec: `../spec.md` · ADR-0001

**What to build:** com uma chave de API de escopo `leads:write`, a landing (ou um `curl`) envia uma simulação ao CRM. O CRM encontra o contato pelo telefone ou cria um novo, aplica a etiqueta `lead-site` e guarda a simulação crua: despesas, contato como o lead digitou e origem (UTMs, referrer, página). A simulação ganha um código curto (`FD-` + 4 caracteres sem ambíguos). A resposta devolve o código, o contato e se o contato é novo. Nenhum cálculo (ADR-0002). Mudanças isoladas do original wacrm, conforme o AGENTS.md.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Nova migração cria as tabelas de simulação e de despesas, com RLS: membros da conta leem, só o service role escreve. Roda limpa em `supabase db reset --local`.
- [ ] Novo escopo `leads:write` aparece na tela de chaves de API, com descrição em pt e en.
- [ ] Chamada válida responde 201 com código, id da simulação, id e link do contato e `isNewContact`.
- [ ] Telefone em dígitos nacionais com DDD vira E.164 (`+55…`). O mesmo telefone não duplica o contato.
- [ ] Payload inválido responde 400 com os campos errados. Chave sem escopo responde 403.
- [ ] Código único por conta. Em colisão, gera outro.
- [ ] Testes (vitest) cobrem contato novo, contato existente, telefone inválido, chave sem escopo e colisão de código.
- [ ] O formato do payload bate com o schema da simulação da landing.
