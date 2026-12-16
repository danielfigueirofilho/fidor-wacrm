# 16: Coluna "Simulação" na lista de contatos

Spec: `../spec.md` · decisão D8 do Daniel (15/12/2026), texto em `C:\dev\fidor\.leads-notes\DECISOES.md`

**What to build:** na lista de contatos (`/contacts`), uma coluna nova "Simulação" com o total em R$ da simulação **mais recente** do contato (não a soma de todas). Contato sem simulação mostra "—". Clicar no valor abre `/leads/{código}` dessa simulação. Use a mesma agregação do ticket 14 (total = soma de `value_cents`, sem converter periodicidade).

A lista de contatos é tela do wacrm original, e o Daniel pediu a coluna explicitamente: mexa o mínimo em `src/app/(dashboard)/contacts/page.tsx` e coloque a busca dos totais e a célula em `src/lib/leads/` e `src/components/leads/`. A busca dos totais é uma consulta só para os contatos da página atual, nunca uma por linha.

**Blocked by:** 14 (agregação dos totais).

**Status:** resolved

- [x] Coluna "Simulação" com o total em R$ da simulação mais recente, ou "—".
- [x] Clicar no valor abre `/leads/{código}`.
- [x] Uma consulta só por página de contatos. Teste cobre isso.
- [x] Busca, filtros, paginação e seleção da lista de contatos continuam funcionando como antes.
- [x] Textos em pt, en, es e ko. Diff mínimo em `contacts/page.tsx`, sem reformatar o arquivo.

## Comments

A busca é `loadLatestSimulationTotals` em `src/lib/leads/contact-list-simulations.ts`: uma leitura de `lead_simulation_summaries` (`id, account_id, contact_id, code, submitted_at, total_cents`) para os contatos da página, filtrada por `account_id`, ordenada por `submitted_at` descendente, e fica a primeira linha de cada contato. A view da migração 073 não foi copiada para esta branch. A célula é `ContactSimulationTotal` em `src/components/leads/contact-simulation-total.tsx` (link `/leads/{código}`, ou "—"). A coluna aparece a partir de `lg`, como "Created". Testes com o cliente simulado: `src/lib/leads/contact-list-simulations.test.ts` e `src/components/leads/contact-simulation-total.test.tsx`. A `dev` `ba3fb13` (073) entrou no merge `6cc80b1`. No banco local a view está com `security_invoker` e o `total_cents` bate com a soma de `value_cents` de cada simulação. No contato com três simulações, a mais recente é `FD-GM7G` (330000 centavos); `FD-XT5G` (310000) e `FD-UFL4` (614050) não entram na coluna. Checagem: lint 0 erros e 39 avisos, typecheck, 191 arquivos e 1963 testes.
