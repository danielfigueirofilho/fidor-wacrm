# 16: Coluna "Simulação" na lista de contatos

Spec: `../spec.md` · decisão D8 do Daniel (15/12/2026), texto em `C:\dev\fidor\.leads-notes\DECISOES.md`

**What to build:** na lista de contatos (`/contacts`), uma coluna nova "Simulação" com o total em R$ da simulação **mais recente** do contato (não a soma de todas). Contato sem simulação mostra "—". Clicar no valor abre `/leads/{código}` dessa simulação. Use a mesma agregação do ticket 14 (total = soma de `value_cents`, sem converter periodicidade).

A lista de contatos é tela do wacrm original, e o Daniel pediu a coluna explicitamente: mexa o mínimo em `src/app/(dashboard)/contacts/page.tsx` e coloque a busca dos totais e a célula em `src/lib/leads/` e `src/components/leads/`. A busca dos totais é uma consulta só para os contatos da página atual, nunca uma por linha.

**Blocked by:** 14 (agregação dos totais).

**Status:** ready-for-agent

- [ ] Coluna "Simulação" com o total em R$ da simulação mais recente, ou "—".
- [ ] Clicar no valor abre `/leads/{código}`.
- [ ] Uma consulta só por página de contatos. Teste cobre isso.
- [ ] Busca, filtros, paginação e seleção da lista de contatos continuam funcionando como antes.
- [ ] Textos em pt, en, es e ko. Diff mínimo em `contacts/page.tsx`, sem reformatar o arquivo.
