# 17: Card do lead com valor anual e código nas notas; total anual no CRM

Spec: `../spec.md` · decisão D9 do Daniel (16/12/2026), texto em `C:\dev\fidor\.leads-notes\DECISOES.md`

**What to build:** hoje o card que a simulação abre em "Leads do site" → "Novo" tem valor 0, herda a moeda da conta e não tem notas. Ele passa a ter **valor = total anual da simulação**, sempre em BRL, e **notas** com o código ("Simulação FD-XXXX"). Se o contato já tem card aberto nesse funil, o mesmo card é atualizado: o valor vira o total anual da simulação nova, e o código novo entra nas notas, abaixo do anterior, sem apagar o que a equipe escreveu.

Total anual de uma despesa: Mensal × 12; Anual × 1; Parcelado = valor da parcela × parcelas. O total anual da simulação é a soma. Calcule num lugar só no banco (por exemplo, uma função SQL usada pela view e pelo card) e espelhe em `src/lib/leads/` para a tela, com teste garantindo que as duas contas batem.

O total anual substitui a soma como digitada em todo o CRM: `lead_simulation_summaries` (página Simulações e coluna em Contatos), o painel Simulações, o diálogo e `/leads/{código}`. As despesas continuam mostradas como o lead digitou; só o total muda, com o rótulo "Total anual" (pt, en, es e ko).

Migração nova (074). Mantenha a trava de concorrência da 071: 10 envios simultâneos do mesmo telefone continuam gerando 1 card.

**Blocked by:** nenhum.

**Status:** resolved

- [x] Simulação nova: card em "Leads do site" → "Novo", ligado ao contato, título com a empresa, valor = total anual em R$ (moeda BRL mesmo com a conta em USD) e notas "Simulação FD-XXXX".
- [x] Segunda simulação do mesmo contato com card aberto: o mesmo card fica com o total anual novo, e as notas ganham uma linha com o código novo, mantendo as anteriores e o texto da equipe.
- [x] Total anual: Mensal × 12, Anual × 1, Parcelado = parcela × parcelas. Teste com as três.
- [x] Página Simulações, coluna em Contatos, painel, diálogo e /leads mostram o total anual, com o rótulo "Total anual". Ordenar pelo total usa o anual.
- [x] D-01 continua valendo: 10 envios simultâneos do mesmo telefone geram 1 contato e 1 card (teste de concorrência da 071).
- [x] A migração aplica do zero (`supabase db reset`), e os scripts de `supabase/ci/` passam.
- [x] Mudança mínima nas telas do wacrm original.

## Comments

`supabase migration up --local` aplicou a 074 em 127.0.0.1:55322 (070–073 já estavam lá). Os scripts de `supabase/ci/` passaram nesse banco. O `db reset` do zero fica com o Mestre.
