# `redeem_invitation` passa a tratar as tabelas de leads como dados da conta

Data: 15/12/2026 · Status: accepted

A migração 047 define `redeem_invitation`: ao aceitar um convite, a função apaga a conta pessoal vazia de quem entrou. "Vazia" significa sem linhas nas tabelas que pertencem à conta. A 070 cria `lead_simulations`, `lead_simulation_expenses` e `lead_settings`, com `account_id` apontando para `accounts`. Sem um `SELECT` nessas tabelas, a função apagaria uma conta que já tem simulação. Por isso a 070 substitui o corpo da 047 e inclui as três tabelas na checagem de dados, no mesmo padrão das outras tabelas da conta.

O aviso ficou só neste ADR. A 070 já foi aplicada; editar o arquivo, mesmo num comentário, muda o texto que o histórico de migração confere.

## Considered Options

- **Não mexer em `redeem_invitation`.** Rejeitada: uma conta pessoal com simulação e sem o resto seria apagada no aceite do convite, e a simulação iria junto (`ON DELETE CASCADE`).
- **Impedir o delete só com a foreign key, sem reescrever a função.** Não basta: a função apaga a conta de propósito quando entende que ela está vazia. A chave só segura o delete se a função souber olhar a tabela antes.

## Consequences

- O próximo merge do upstream que trouxer outra versão de `redeem_invitation` (uma migração nova com `CREATE OR REPLACE`) cobre esta. Quem integrar precisa recolocar as três tabelas de leads na checagem, ou a conta volta a ser apagada com simulação dentro.
- O teste `src/lib/auth/redeem-invitation-migration.test.ts` lê a definição mais nova da função e falha se uma tabela com `account_id` ficar de fora. Ele é o lembrete na hora do merge.
