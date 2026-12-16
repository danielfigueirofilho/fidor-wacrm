# 14: Página de Simulações

Spec: `../spec.md` · decisão D8 do Daniel (15/12/2026), texto em `C:\dev\fidor\.leads-notes\DECISOES.md`

**What to build:** uma página "Simulações" no menu do CRM, parecida com a tela de Contatos, que lista as simulações da conta em ordem cronológica (mais recente primeiro), com paginação. Colunas: código, data e hora do envio, contato (link para o contato), empresa, total em R$ (soma de `value_cents` das despesas, como o lead digitou, sem converter periodicidade), quantidade de despesas e origem (UTM, ou o site de origem quando não houver UTM). Um campo de busca aceita o código (FD-XXXX), o nome do contato ou o nome da empresa. Filtros por período e por origem (campanha/UTM). Ordenação clicando em qualquer coluna, inclusive o total. Clicar no código ou na linha abre `/leads/{código}` (ticket 15).

Busca, filtro, ordenação e paginação são feitos no banco, não no navegador. Para ordenar e paginar pelo total, use uma view com `security_invoker = true` (ou uma função) numa migração nova, que respeite a RLS das tabelas `lead_*`. O ticket 16 reaproveita essa mesma agregação.

Da tela original do wacrm, só entra a linha nova no menu (`sidebar.tsx`), com diff mínimo. O resto fica em `src/app/(dashboard)/simulations/`, `src/components/leads/` e `src/lib/leads/`.

**Blocked by:** nenhum.

**Status:** ready-for-agent

- [ ] Item "Simulações" no menu, para todos os papéis que veem contatos. O Visualizador vê a lista e não edita nada.
- [ ] Lista com as colunas acima, a mais recente primeiro, paginada. Contato com link para `/contacts?contact={id}`.
- [ ] Total em R$ (sempre BRL), soma das despesas da simulação.
- [ ] A busca por código, nome do contato ou empresa funciona com e sem acento e sem diferenciar maiúsculas.
- [ ] Os filtros por período e por origem combinam com a busca e com a ordenação.
- [ ] A ordenação funciona em todas as colunas, nos dois sentidos, e se mantém ao trocar de página.
- [ ] Simulação de outra conta nunca aparece (RLS). Teste cobre isso.
- [ ] A migração aplica do zero (`supabase db reset`) e não muda nada das tabelas do wacrm original.
- [ ] Textos em pt, en, es e ko. Estado vazio ("Nenhuma simulação ainda") e sem resultado na busca.
- [ ] Testes cobrem a consulta (busca, filtros, ordenação, paginação) e a tela.
