# 02: O token de convite não fica gravado no usuário

Origem: QA do ticket 01 (defeito D-08 e observação 21), 16/12/2026. Prints em `C:\dev\fidor\.leads-notes\qa\cadastro-convite\`.

**D-08:** depois do cadastro com convite, `auth.users.raw_user_meta_data->>'invite_token'` ainda traz o token em texto puro. O gatilho da 077 (`signup_requires_invite`) só roda em `BEFORE INSERT`; o GoTrue faz um `UPDATE` logo depois (login imediato, e em produção também na confirmação do e-mail) e regrava o metadata com o token. Contraria o ADR 0005.

**What to build:**

- Migração nova **078** (a 077 já está no PR e no banco local: não a edite). O token sai de `raw_user_meta_data` também em todo `UPDATE` de `auth.users` (por exemplo, um `BEFORE UPDATE` que só remove a chave `invite_token`, sem validar convite). A validação do convite continua só no `INSERT`.
- Limpe os usuários que já existem com a chave (`UPDATE auth.users SET raw_user_meta_data = raw_user_meta_data - 'invite_token' WHERE raw_user_meta_data ? 'invite_token'`).
- **Observação 21:** quando o cadastro é recusado pelo banco (o GoTrue devolve "Database error saving new user"), o `/signup` mostra uma mensagem amigável em vez do texto cru: "Este convite não vale mais. Peça um novo link ao administrador da sua conta." (pt; en, es e ko equivalentes). Outros erros continuam como estão.
- Atualize o ADR 0005 com uma linha sobre o `UPDATE`.

**Blocked by:** 01.

**Status:** resolved

- [x] Teste de banco (no `supabase/ci/signup-invite-check.sql`): depois do INSERT com token, um UPDATE que regrava o metadata com `invite_token` não deixa a chave gravada.
- [x] Usuários antigos com a chave ficam limpos depois da 078.
- [x] `/signup` com recusa do banco mostra a mensagem amigável. Teste de componente.
- [x] A migração aplica do zero e os scripts de `supabase/ci/` passam.

## Comments

Prova da 078 no banco local (`supabase_db_wacrm`, 55322), só dentro de transação com `ROLLBACK`: a migração aplica, o `signup-invite-check.sql` passa, e o usuário que já tinha `invite_token` fica sem a chave (o restante do metadata igual). Os scripts de `supabase/ci/` rodaram na mesma forma, cada um na sua transação, com `DELETE FROM public.profiles` antes nos que criam usuário. `new-project-grants-after.sql` falha igual sem a 078: `authenticated` já não tem `DELETE` em `messages` neste banco.
