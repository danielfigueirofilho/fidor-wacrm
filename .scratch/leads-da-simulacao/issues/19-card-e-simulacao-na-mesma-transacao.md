# 19: Card e simulação gravados na mesma transação

Spec: `../spec.md` · issue do GitHub #3 (achado ALTO da revisão do PR #1) · correção aprovada pelo Daniel em 16/12/2026: "Proceda conforme correção sugerida"

**What to build:** hoje `receiveSimulation` (`src/lib/leads/receive-simulation.ts`) chama `open_lead_deal` numa RPC e só depois `insert_lead_simulation` em outra. Se o insert falha (estouro de valor, retries do código esgotados, erro do banco), sobra um card de R$ 0, sem notas, em "Leads do site" → "Novo". Abrir ou atualizar o card passa a acontecer **na mesma transação** do insert da simulação: se a simulação não grava, o card também não (nem o novo, nem a atualização de valor e notas de um card existente).

Migração nova (075). As 070 a 074 já estão no banco hospedado: não edite migração antiga. Mantenha tudo o que a 071 e a 074 garantem: a trava de concorrência (10 envios simultâneos do mesmo telefone geram 1 contato e 1 card), o valor anual em BRL e as notas "Simulação FD-XXXX" acumuladas. O contato e a tag "Lead do site" continuam sendo gravados antes, como hoje.

**Blocked by:** nenhum.

**Status:** ready-for-agent

- [ ] Falha no insert da simulação (por exemplo, `value_cents` acima do limite de INTEGER): nenhum card novo fica no funil, e um card já aberto do contato não muda de valor nem de notas. Teste de banco que prova isso.
- [ ] Caminho feliz igual ao de hoje: simulação nova abre card com total anual e "Simulação FD-XXXX"; segunda simulação atualiza o mesmo card.
- [ ] D-01 continua valendo (teste de concorrência da 071).
- [ ] O retry de código duplicado continua funcionando, sem criar card a mais.
- [ ] A migração aplica do zero, e os scripts de `supabase/ci/` passam (ajuste ou acrescente um que cubra a falha).
- [ ] Mudança mínima fora de `src/lib/leads/` e das migrações.
