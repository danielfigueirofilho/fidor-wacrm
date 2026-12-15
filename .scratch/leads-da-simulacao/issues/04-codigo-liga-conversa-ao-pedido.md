# 04: Código da simulação liga a conversa ao pedido

Spec: `../spec.md` · ADR-0001

**What to build:** o lead pode escrever no WhatsApp de um número diferente do que digitou. Na inbox, o painel lateral da conversa mostra as simulações do contato e também as simulações cujo código aparece nas mensagens da conversa. A equipe também acha uma simulação pelo código, numa busca que leva ao contato dela.

**Blocked by:** 03

**Status:** resolved

- [x] Conversa de um contato com simulações mostra o painel na lateral da inbox.
- [x] Conversa de outro contato que contém um código válido da conta mostra a simulação desse código, indicando que ela pertence a outro contato.
- [x] Código de outra conta não aparece.
- [x] A busca por código leva ao contato da simulação. Código inexistente mostra aviso.

## Comments

A inbox monta `ConversationSimulations` em `contact-sidebar.tsx` e passa o id da conversa aberta. `loadConversationSimulations` filtra `account_id`: código de outra conta não aparece. Simulação de outro contato da mesma conta ganha `belongsToAnotherContact` ("Pertence a outro contato"). `/leads/[code]` redireciona para `/contacts?contact=<id>`; código ausente ou de outra conta mostra "Nenhuma simulação com o código {code}".
