# O cálculo da simulação fica fora do sistema por enquanto

Data: 15/12/2026 · Status: accepted

A simulação chega ao CRM como dado cru (despesas e contato) e é a equipe da Fidor que calcula, à mão, quanto pode liberar no caixa do lead, e responde a ele. Não há cálculo automático, nem para o lead nem como pré-triagem interna, porque a conta real é específica demais para a regra simples que existia: ela depende de elegibilidade, documentos e condições de contrato. Um número automático errado ensinaria a equipe a desconfiar dele, e mostrado ao lead viraria promessa.

## Consequences

- A landing deixa de calcular e de mostrar resultado. O rascunho que existia (`summarizeSimulationResult`, `toAnnualCents`, `toMonthlyEquivalentCents` e `isPotentiallyEligible` em `fidor-lps/src/lib/simulation-schema.ts`) sai do código. Para recuperá-lo, veja o histórico do git do `fidor-lps` (commit `f642e61` e anteriores).
- Quando o cálculo estiver definido, o lugar dele é o CRM, como apoio à equipe sobre os dados já guardados. Um ponto de partida: total mensal e anual por despesa, despesas potencialmente elegíveis, e VR/VA fora do modelo inicial. As tabelas de simulação já têm o que é preciso.
- Mostrar valores ao lead exige rever as regras de texto do `fidor-lps/AGENTS.md` (resultado sempre ilustrativo, Plus sujeito a aprovação).
