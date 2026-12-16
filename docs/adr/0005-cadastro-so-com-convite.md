# O cadastro no CRM só entra com um convite válido

Data: 16/12/2026 · Status: accepted

Qualquer pessoa abria `/signup` e criava uma conta vazia, como dona. O cadastro chama `signUp` com a chave pública, então a mesma conta nascia pela API do Supabase, sem passar pela tela. A decisão do Daniel, em 16/12/2026, é: só entra quem um admin convidou.

A migração 077 cria o gatilho `signup_requires_invite`, BEFORE INSERT em `auth.users`. Se já existe algum perfil, o cadastro só segue quando `raw_user_meta_data.invite_token` é o texto de um convite que existe, não foi aceito e não venceu. O banco compara o SHA-256 em hexadecimal com `account_invitations.token_hash`, o mesmo digest de `hashInviteToken`. A checagem não grava `accepted_at`. Quem consome o convite continua sendo `redeem_invitation`, em `/join/{token}`.

O gatilho tira `invite_token` da linha antes de gravar, para o texto do convite não ficar em `auth.users`. A migração 078 repete essa limpeza em todo `UPDATE` de `auth.users` (o GoTrue regrava o metadata no login e na confirmação do e-mail) e apaga a chave de quem já tinha ficado com ela; esse segundo gatilho não valida o convite. `handle_new_user` (migração 017) engole qualquer erro e devolve `NEW`. A recusa não está lá dentro: um BEFORE INSERT que levanta exceção desfaz o INSERT, e a função antiga não chega a rodar.

Num banco sem nenhum perfil, o primeiro cadastro passa sem convite, para existir um dono. A exceção olha perfis, não usuários.

## Considered Options

- **Travar só a tela.** Rejeitada: a chave pública ainda chamaria `signUp` e criaria a conta.
- **Recusar de dentro de `handle_new_user`.** Rejeitada: o `EXCEPTION WHEN OTHERS` dessa função engoliria a recusa e o usuário nasceria mesmo assim.
- **Consumir o convite no cadastro.** Rejeitada: o resgate em `/join/{token}` continua sendo quem marca o convite como aceito e move a pessoa para a conta.
- **Editar a migração 017.** Rejeitada: migração já aplicada não se edita.

## Consequences

- `/signup` sem convite mostra o aviso e um link para entrar, sem o formulário. Convite inválido, já aceito ou vencido mostra o erro que `/join` já usava. O link "Criar conta" sai da tela de login e continua quando a URL traz o convite.
- Dois cadastros ao mesmo tempo, com o mesmo convite ainda não aceito, podem criar dois usuários. O primeiro `redeem_invitation` ganha; o segundo encontra o convite usado.
- Dois primeiros cadastros simultâneos, num banco vazio, podem os dois passar. É o caso da instalação.
- Uma versão nova de `handle_new_user` vinda do upstream não cobre esta trava: ela é outro gatilho. O cadastro precisa continuar mandando o token em `invite_token`.
- Os scripts de `supabase/ci/` que criam um segundo usuário passam um convite válido nos metadados e não o resgatam, então cada um segue com a própria conta.
