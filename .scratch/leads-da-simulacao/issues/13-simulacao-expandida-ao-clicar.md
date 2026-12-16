# 13: Simulação expandida ao clicar

Spec: `../spec.md` (etapa 3) · pedido do Daniel em 15/12/2026, depois da rodada final do QA

**What to build:** na lateral da inbox e na gaveta do contato, o painel "Simulações" é estreito, e a tabela de despesas só se lê rolando para o lado. Ao clicar numa simulação, ela abre numa visão expandida (um diálogo largo, com os componentes de UI que o CRM já usa), com a tabela de despesas inteira visível (tipo, fornecedor, valor, periodicidade, parcelas, renovação), o contato como o lead digitou, a origem, a data, o código com a dica do endereço `/leads/{código}` (D7) e, quando for o caso, o aviso "Pertence a outro contato". O painel compacto continua como está. Tudo em `src/components/leads/`, sem mexer nas telas do wacrm original.

**Blocked by:** D7 no CRM (mesmo componente, `contact-simulations-panel.tsx`).

**Status:** ready-for-agent

- [ ] Clicar (ou Enter/Espaço, pelo teclado) numa simulação do painel abre a visão expandida. Esc, o botão de fechar e o clique fora fecham, e o foco volta para a simulação.
- [ ] A visão expandida mostra todas as colunas da tabela sem rolagem horizontal numa tela de computador comum (1280 px ou mais). No celular, ela ocupa a tela e pode rolar.
- [ ] Mostra também o contato como o lead digitou, a origem, a data, o código com a dica `/leads/{código}` e "Pertence a outro contato" quando for o caso.
- [ ] Funciona na lateral da inbox e na gaveta do contato. O Visualizador vê e não edita nada.
- [ ] Valores em R$. Textos em pt, en, es e ko.
- [ ] Testes cobrem abrir, fechar, o conteúdo e o teclado.
