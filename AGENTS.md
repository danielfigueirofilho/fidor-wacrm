## Fidor

Este repositório é o CRM de WhatsApp da Fidor, um fork do [wacrm](https://github.com/ArnasDon/wacrm) (MIT). Termos do negócio: [GLOSSARY.md](GLOSSARY.md). Decisões: [docs/adr/](docs/adr/). Specs e issues: `.scratch/<feature>/` (ver `docs/agents/issue-tracker.md`).

**Mudanças da Fidor ficam isoladas do original**, para continuar puxando correções do wacrm:

- Código novo em pastas próprias (`src/lib/leads/`, `src/components/leads/`, `src/app/api/v1/leads/`…), não espalhado nos arquivos do original.
- Migrações novas numeradas depois das do original. Nunca editar uma migração que já existe.
- Arquivos do original: o mínimo de edição possível, por exemplo uma linha que monta um componente nosso. Se a mudança no original for grande, registrar o motivo numa ADR.

Regras de texto para o lead (Fidor Plus, Fôlego, termos proibidos): `../fidor-lps/AGENTS.md`, seção "Contexto do negócio". Elas valem também para as mensagens automáticas do CRM.
