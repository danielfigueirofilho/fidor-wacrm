# 07: Boas-vindas da simulação configuradas

Spec: `../spec.md`

**What to build:** quando o lead escreve no WhatsApp sobre a simulação, recebe uma resposta automática uma única vez. O agente redige o texto seguindo as regras de texto para o lead (`fidor-lps/AGENTS.md`, "Contexto do negócio") e grava o rascunho abaixo, em "Comments". O Daniel aprova e configura na tela de automações do CRM. Sem código.

**Blocked by:** None (can start immediately).

**Status:** ready-for-human

- [ ] Rascunho do texto gravado neste arquivo e aprovado pelo Daniel.
- [ ] Automação: gatilho por palavra-chave, contém `simula`, sem diferenciar maiúsculas. Condição: contato **sem** a etiqueta `boas-vindas-simulacao`. Ações: enviar o texto aprovado e aplicar a etiqueta.
- [ ] Teste manual: mensagem com "simulação" ou "simulacao" recebe a resposta. A segunda mensagem não recebe. Mensagem sem "simula" não recebe.
- [ ] Chave de API com escopo `leads:write` criada na conta da Fidor e guardada para a variável de ambiente da landing (depende do ticket 01 estar no ar).

## Comments
