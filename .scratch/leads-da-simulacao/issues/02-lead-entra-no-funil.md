# 02: Lead entra no funil "Leads do site"

Spec: `../spec.md` · ADR-0001

**What to build:** quando a primeira simulação de uma conta chega, o CRM cria o funil "Leads do site" com as etapas Novo → Simulação em cálculo → Simulação enviada → Documentos solicitados → Análise e proposta → Cliente → Perdido e guarda qual funil é o dos leads. Cada simulação de um contato sem negócio aberto nesse funil abre um card na primeira etapa (por posição, para respeitar etapas que a equipe renomear ou reordenar). Se o contato já tem negócio aberto, a simulação nova só se liga a ele.

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Primeira simulação da conta cria o funil com as 7 etapas. As seguintes reaproveitam o mesmo funil, mesmo que ele seja renomeado.
- [ ] Contato sem negócio aberto: card novo na primeira etapa, ligado à simulação.
- [ ] Contato com negócio aberto: nenhum card novo, simulação ligada ao negócio existente.
- [ ] Etapas adicionadas, renomeadas ou removidas pela tela do funil não quebram a entrada de leads.
- [ ] A resposta da API inclui o id do negócio.
- [ ] Testes cobrem os três casos acima.
