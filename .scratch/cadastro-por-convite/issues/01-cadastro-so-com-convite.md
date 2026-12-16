# 01: Cadastro no CRM só com convite

Pedido do Daniel em 16/12/2026, decisões tomadas na mesma conversa (grill): só entra no CRM quem um admin convidou.

**Hoje:** qualquer pessoa abre `/signup` e cria uma conta própria, vazia, como dona (`handle_new_user`, migração 017). O cadastro chama `supabase.auth.signUp` com a chave pública, então dá para criar conta pela API do Supabase sem passar pela tela. O convite já existe: um admin gera em Configurações → Membros um link `/join/{token}` com papel e validade (`account_invitations`, `token_hash` SHA-256).

**What to build:**
- **Trava no banco (decisão: "Exigir link válido"):** um usuário novo em `auth.users` só é aceito com um token de convite válido (existe, não foi aceito, não venceu). O `/signup` manda o token nos metadados do cadastro; o banco confere o hash e **recusa o cadastro** (erro, sem criar o usuário) quando o token falta ou não vale. Hoje `handle_new_user` engole erros (`EXCEPTION WHEN OTHERS ... RETURN NEW`): a recusa não pode ser engolida. Validar não consome o convite: quem consome continua sendo o resgate em `/join/{token}`.
- **Primeiro usuário:** com o banco sem nenhum perfil (instalação nova), o primeiro cadastro passa sem convite, para existir um dono.
- **Tela (decisão: "Aviso e link de login"):** `/signup` sem convite mostra "O cadastro é só por convite. Peça um link ao administrador da sua conta." e um link para entrar, sem o formulário. O link "Criar conta" sai da tela de login (continua quando há convite na URL). Textos em pt, en, es e ko. Um convite inválido ou vencido no `/signup` mostra o erro já existente do convite.
- **Quem convida (decisão: "Admin e dono"):** fica como está (`requireRole("admin")`).
- **Contas atuais (decisão: "Só a equipe"):** nada a limpar.

Migração nova, com o próximo número livre depois das que estiverem no `dev`. Não edite migração antiga. Registre a decisão num ADR (`docs/adr/0005-...`), porque muda o comportamento do wacrm original. Mudança mínima nas telas do wacrm.

**Blocked by:** nenhum.

**Status:** ready-for-agent

- [ ] `signUp` sem token, com token inexistente, já aceito ou vencido: recusado, nenhum usuário criado. Teste de banco (no script de `supabase/ci/`).
- [ ] `signUp` com token válido: usuário criado, e o resgate em `/join/{token}` funciona como hoje.
- [ ] Banco sem nenhum perfil: o primeiro cadastro passa sem convite.
- [ ] `/signup` sem convite mostra o aviso e o link de login; a tela de login não mostra "Criar conta" sem convite. Testes de componente.
- [ ] A migração aplica do zero, e os scripts de `supabase/ci/` passam.
- [ ] ADR 0005 escrito.
