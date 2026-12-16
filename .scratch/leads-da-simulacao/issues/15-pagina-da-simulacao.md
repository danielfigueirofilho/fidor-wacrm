# 15: Página da simulação em /leads/{código}

Spec: `../spec.md` · decisão D8 do Daniel (15/12/2026), texto em `C:\dev\fidor\.leads-notes\DECISOES.md`

**What to build:** hoje `/leads/{código}` (ticket 04) só redireciona para o contato. Ela passa a ser a página da simulação, mostrando a simulação inteira: código, data e hora, as despesas como o lead digitou (tipo, fornecedor, valor, periodicidade, parcelas, renovação) com o total em R$, o contato como o lead digitou, a origem e um link para o contato no CRM. Reaproveite o componente da visão expandida do ticket 13. O código inexistente continua com a tela que já existe (`MissingSimulationCode`). É para esta página que levam a página de Simulações (ticket 14), o botão "Abrir página da simulação" do diálogo (ticket 13) e o atalho dos e-mails (D7).

**Blocked by:** 13 (componente da visão expandida).

**Status:** ready-for-agent

- [ ] `/leads/FD-XXXX` mostra a simulação inteira, com um link "Ver contato" para `/contacts?contact={id}`.
- [ ] O código é aceito em minúsculas e com espaços nas pontas, como hoje.
- [ ] O código de outra conta ou inexistente mostra a tela de código não encontrado (sem vazar dados).
- [ ] Botão para voltar à lista de Simulações (ticket 14).
- [ ] O Visualizador vê a página e não edita nada.
- [ ] Textos em pt, en, es e ko. Testes cobrem a página e o caso não encontrado.
