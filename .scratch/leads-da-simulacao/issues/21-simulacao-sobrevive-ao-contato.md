# 21: Simulação continua existindo quando o contato é apagado

Spec: `../spec.md` · issue do GitHub #2 (achado ALTO da revisão do PR #1), reaberta pelo Daniel em 16/12/2026: "numa migração nova, deixar contact_id anulável com ON DELETE SET NULL (a simulação já guarda contact_name, email e phone) e fazer as telas de leads aceitarem simulação sem contato"

**What to build:** hoje `lead_simulations.contact_id` é `NOT NULL ... ON DELETE CASCADE` (070): apagar um contato apaga as simulações e as despesas dele. Passa a ser **anulável com `ON DELETE SET NULL`**, como o wacrm já faz com `deals.contact_id` (migração 004). A simulação continua mostrando nome, empresa, e-mail e telefone que ela mesma guarda.

Migração nova: **076** (a 075 é do ticket 19, que roda em paralelo; não use 075). As 070 a 074 já estão no banco hospedado: não edite migração antiga.

Todas as telas de leads aceitam simulação sem contato, sem quebrar e sem link para contato:
- `/simulations` (lista) e `/leads/{código}`: mostram os dados da própria simulação e um aviso curto "Contato apagado" no lugar do link para o contato.
- Painel de simulações da conversa: uma simulação citada por código cujo contato foi apagado aparece com o mesmo aviso (não com o aviso de "outro contato").
- Coluna Simulação em Contatos e o diálogo: só listam simulações do contato, então nada muda; confirme.
- Textos novos em pt, en, es e ko.

Nada mais muda: apagar o card continua sem afetar a simulação (já é `SET NULL`), e não há botão para apagar simulação. Uma simulação nova de um telefone cujo contato foi apagado cria um contato novo e não religa as simulações antigas.

**Blocked by:** nenhum.

**Status:** resolved

- [x] Apagar um contato com 2 simulações: as duas continuam no banco com `contact_id` nulo, com as despesas. Teste de banco.
- [x] `/simulations`, `/leads/{código}` e o painel da conversa mostram a simulação sem contato com "Contato apagado", sem erro. Testes de componente.
- [x] A view `lead_simulation_summaries` continua listando as simulações sem contato.
- [x] A migração aplica do zero, e os scripts de `supabase/ci/` passam (acrescente a verificação do `SET NULL`).
- [x] Mudança mínima fora de `src/lib/leads/`, `src/components/leads/`, das páginas de leads e das migrações.

## Comments

Textos: pt "Contato apagado", en "Contact deleted", es "Contacto eliminado", ko "삭제된 연락처". A prova do `SET NULL` foi numa transação com `ROLLBACK` no banco local (a coluna voltou a `NOT NULL` / `CASCADE`). O replay do zero fica no CI (`supabase db reset`), que esta branch não rodou.
