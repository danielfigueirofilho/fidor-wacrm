# 12: Landing e CRM no ar na VPS

Spec: `../spec.md` · ver também `../../../../CLAUDE.md` (mapa da pasta fidor), seção Hospedagem

**What to build:** a landing e o CRM rodam na VPS da Hostinger, ao lado do `lia-fig` (sistema principal, já em produção), cada um no seu subdomínio, atrás do proxy reverso, e o lead real chega ao CRM.

**Blocked by:** 05, 06, 08

**Status:** ready-for-human

- [ ] Domínios definidos com a equipe de hospedagem (proposta: landing em `fidor.com.br`/`www`, CRM em `crm.fidor.com.br`).
- [ ] Portas sem conflito com o `docker-compose.prod.yml` do `lia-fig`.
- [ ] Variáveis de ambiente da landing e do CRM configuradas, incluindo a URL pública do CRM no CRM.
- [ ] Domínio `fidor.com.br` verificado no Resend (SPF, DKIM) e e-mails saindo de `contato@fidor.com.br`.
- [ ] Webhook da Meta apontando para o domínio final do CRM.
- [ ] Teste ponta a ponta em produção: simulação enviada → contato e card no CRM → e-mails recebidos → mensagem no WhatsApp → boas-vindas.
