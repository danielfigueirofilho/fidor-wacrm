# 13: Simulação expandida ao clicar

Spec: `../spec.md` (etapa 3) · pedido do Daniel em 15/12/2026, depois da rodada final do QA

**What to build:** na lateral da inbox e na gaveta do contato, o painel "Simulações" é estreito, e a tabela de despesas só se lê rolando para o lado. Ao clicar numa simulação, ela abre numa visão expandida (um diálogo largo, com os componentes de UI que o CRM já usa), com a tabela de despesas inteira visível (tipo, fornecedor, valor, periodicidade, parcelas, renovação), o contato como o lead digitou, a origem, a data, o código com a dica do endereço `/leads/{código}` (D7) e, quando for o caso, o aviso "Pertence a outro contato". O painel compacto continua como está. Tudo em `src/components/leads/`, sem mexer nas telas do wacrm original.

**Blocked by:** D7 no CRM (mesmo componente, `contact-simulations-panel.tsx`).

**Status:** resolved

- [x] Clicar (ou Enter/Espaço, pelo teclado) numa simulação do painel abre a visão expandida. Esc, o botão de fechar e o clique fora fecham, e o foco volta para a simulação.
- [x] A visão expandida mostra todas as colunas da tabela sem rolagem horizontal numa tela de computador comum (1280 px ou mais). No celular, ela ocupa a tela e pode rolar.
- [x] Mostra também o contato como o lead digitou, a origem, a data, o código com a dica `/leads/{código}` e "Pertence a outro contato" quando for o caso.
- [x] Funciona na lateral da inbox e na gaveta do contato. O Visualizador vê e não edita nada.
- [x] Valores em R$. Textos em pt, en, es e ko.
- [x] Testes cobrem abrir, fechar, o conteúdo e o teclado.
- [x] O diálogo continua e, ao lado do código, tem o link "Abrir página da simulação" para `/leads/{código}` (pt, en, es e ko). A visão expandida é o componente `SimulationExpanded`, que recebe a simulação e pode ser usado fora do diálogo (página `/leads/{código}`, ticket 15).
- [x] A dica `/leads/{código}` fica inteira numa linha (`whitespace-nowrap` no endereço), para o código não quebrar no meio na gaveta estreita.

## Comments

O painel compacto continua igual e não leva o link da página (ele ficaria debaixo do botão que abre o diálogo). Cada simulação ganha um `DialogTrigger` (botão) por cima do card, então Enter e Espaço abrem. O diálogo é o de `src/components/ui/dialog.tsx`: o botão de fechar, Esc e o clique fora são o padrão, e o foco volta para o botão que abriu. Dentro do diálogo, `SimulationExpanded` recebe só a simulação: tabela sem `min-w-[36rem]`, contato, origem, data, código, dica `/leads/{código}` e, ao lado do código, o link "Abrir página da simulação". O ticket 15 reutiliza esse componente na página `/leads/{código}`. Em `sm` o diálogo vai até `max-w-5xl`, e no celular ocupa a altura da tela e rola. A inbox e a gaveta usam o mesmo `ContactSimulationsPanel`. Nenhuma tela do wacrm original foi editada. O Vitest deste repositório não tem DOM, então o teste vê o botão, o link, o conteúdo expandido e as classes do diálogo, não o clique em si. Decisão D8. A dica da D7 usa `t.rich` com o endereço em `<span class="whitespace-nowrap">`, para a gaveta estreita não quebrar o código no meio (observação 7 da Ambar).

D-05: o diálogo dentro da gaveta pede o próprio fundo (`forceOverlay`), porque o Base UI não desenha o backdrop de um diálogo aninhado. O clique fora cai nesse fundo e fecha; Esc, o botão fechar e o foco de volta continuam o padrão. Observação 8: no celular a data fica abaixo do código, o diálogo não rola para o lado, e só a tabela de despesas rola (`overflow-x-auto`). A partir de `sm` a data volta para o lado e a tabela cabe sem rolagem.
