# A landing entrega os leads ao CRM por uma rota própria, e o lead escreve primeiro no WhatsApp

Data: 15/12/2026 · Status: accepted

O formulário de simulação da landing (`fidor-lps`) entrega cada lead a uma rota nova da API pública do CRM, autenticada por chave de API da conta. O CRM é o único lugar onde o lead fica: não há planilha em paralelo. Ele guarda a simulação crua em tabelas próprias e abre um negócio no funil "Leads do site". Depois de enviar, o lead não vê nenhum valor. Ele recebe uma confirmação, por e-mail e na tela, e um botão que abre o WhatsApp com uma mensagem pronta para o número do CRM. Quem manda a primeira mensagem é o lead, e não a Fidor, porque mensagem iniciada pela empresa fora da janela de 24h exige template pago da Meta. Com o lead escrevendo primeiro, a janela abre e as boas-vindas e a conversa seguem sem custo de template.

## Considered Options

- **A landing grava direto no banco do CRM.** Rejeitada: amarra o deploy da landing ao schema do CRM e duplica regras como deduplicação por telefone e criação de contato.
- **Usar só o `POST /api/v1/contacts` existente.** Rejeitada: a API pública não grava simulação, nota nem negócio, então os dados do formulário se perderiam.
- **A Fidor dispara a primeira mensagem (template).** Rejeitada pelo custo por lead e porque um texto automático sobre o Fidor Plus é o maior risco de promessa errada.
- **Mostrar ao lead um resultado calculado na tela.** Rejeitada por agora; ver ADR-0002.

## Consequences

- O CRM ganha um escopo de chave de API para leads. A landing guarda a URL do CRM e a chave em variáveis de ambiente.
- Se o CRM não responder, a landing manda os dados por e-mail à equipe e o lead vê a confirmação normalmente. O lead não se perde, mas a equipe cadastra à mão nesse caso.
- Quem envia e-mail (confirmação ao lead, aviso à equipe, fallback) é a landing, pelo Resend: um só lugar com credencial de e-mail, e o fallback funciona mesmo com o CRM fora. Se um dia entrarem leads de outras origens além da landing, o aviso à equipe deve migrar para o CRM.
- O lead pode escrever de um número diferente do que digitou. O código da simulação na mensagem pronta é o que liga a conversa ao pedido.
- Detalhes de implementação: `.scratch/leads-da-simulacao/spec.md`.
