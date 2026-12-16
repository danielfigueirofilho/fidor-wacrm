# 03: Painel "Simulações" na página do contato

Spec: `../spec.md`

**What to build:** na página do contato, a equipe vê todas as simulações dele, da mais nova para a mais antiga. Cada uma mostra o código, a data, a tabela de despesas (tipo, fornecedor, valor, periodicidade, parcelas, renovação), o contato como o lead digitou e a origem. É a tela de onde a equipe faz a simulação à mão. O painel entra no original wacrm com o mínimo de edição.

**Blocked by:** 01

**Status:** resolved

- [x] Contato com simulações mostra o painel com todas elas. Contato sem simulação não mostra o painel.
- [x] Valores em reais, formatados. Periodicidade "Parcelado" mostra o número de parcelas.
- [x] Textos em pt e en nos arquivos de tradução.
- [x] Viewer vê, mas nada no painel é editável.

## Comments

Os valores da landing estão em centavos de real (`SIMULATION_CURRENCY`). O painel formata sempre em BRL, mesmo numa conta em USD. A inbox continua no ticket 04: o componente presentacional é `ContactSimulationsPanel` e a leitura é `loadContactSimulations`.
