# Consultório Aberto · Business plan

**Verdict: Not yet**

- ✓ Each cliente-mês pagante earns $199.50 before fixed costs (80% contribution).
- ✓ Year 1 operating profit: $13,731.
- ✓ Break-even is 6 cliente-mês pagantes a day against a capacity of 60.
- ✗ 0 of 20 simulated buyers buy (0%, the bar is 25%).

| key number | |
| --- | ---: |
| Price | $250.00 a cliente-mês pagante |
| Profit margin at plan | 64% per cliente-mês pagante |
| Break-even | 6 cliente-mês pagantes a day |
| Year 1 operating profit | $13,731 |
| Startup spend | $3,540 |
| Cash needed before it pays for itself | $6,145 |
| Startup money earned back | month 10 |
| Buyer panel | 0 buy · 20 pass |

## The idea

Ideia revista em 25/11/2026. Gerado a partir de `PRODUCT.md`, `docs/spec/01`, `07`, `11`, `docs/brand.md` e das decisões do dono em 25/11/2026. Não altera código nem renomeia nada.

### O negócio

Recepcionista virtual com IA que transforma conversas no WhatsApp em horários marcados e ajuda a recuperar interessados que sumiram. Atende pelo WhatsApp oficial (Coexistência: o dono continua usando o app no celular), agenda no Google Agenda, mantém uma lista simples de clientes e mostra resultados.

### Para quem

Pequenos negócios e profissionais autônomos de serviço com hora marcada no Brasil. Piloto: um quiropraxista. Em seguida, negócios locais que ele indica: salões, estúdios, terapeutas, personal trainers e similares.

### O problema (nas palavras do dono do negócio)

"Eu atendo e não consigo responder. Quando vejo, o cliente já foi para outro." Mensagem sem resposta, retorno esquecido, agenda desorganizada.

### O que está decidido

- Mercado: pequenos negócios de serviço com hora marcada (dono, 25/11/2026).
- MVP: recepcionista com IA + Google Agenda + WhatsApp oficial (Coexistência) + lista simples de clientes + resultados.
- Nome: **Consultório Aberto**, mantido pelo dono em 25/11/2026 (substitui a busca por um nome mais amplo). Primeiro público: saúde e bem-estar que atende sozinho.
- Não é CRM corporativo nem "sistema operacional de IA" (`docs/spec/11`).

### O que NÃO está provado

Nenhum cliente pagante, depoimento ou métrica real ainda. Preços são hipótese (`docs/spec/07`). Todo número neste pacote vem do repositório (com fonte) ou está marcado como hipótese.

### Linha de posicionamento (recomendada)

Para o dono de um pequeno negócio com hora marcada, que perde clientes porque não consegue responder o WhatsApp enquanto atende, o Consultório Aberto é a recepcionista virtual com IA que transforma conversas em horários marcados e ajuda a recuperar quem sumiu, sem trocar o seu número e com você no controle.

### Atualização da suíte (25/11/2026)

Preços: Essencial R$ 197, Agenda R$ 297, Pro R$ 497, Clínica R$ 697 (2 profissionais; do 3º, R$ 147/mês cada). Implantação: removida (configuração assistida incluída). Teste: 14 dias da conexão do WhatsApp, até 100 conversas. Entrada por convite com onboarding guiado de cerca de 9 minutos. Cada cliente paga a Meta no próprio cartão (1.000 respostas/mês grátis por número). Detalhes em `pricing.md`; linha de posicionamento final em `marketing.md`.

### Atualização (30/11/2026)

Decisão do dono: implantação R$ 497 (uma vez), sem teste grátis, entrada pelo Essencial R$ 197; Agenda R$ 297, Pro R$ 497 e Clínica R$ 697 (+R$ 147 por profissional a partir do 3º). Entrada continua por convite. Detalhes em `pricing.md`; texto da landing em `landing-copy.md`.

## Summary

**Veredito: Not yet (ainda não).** O que precisa mudar: **prova de confiança.** 0 de 18 compradores simulados compraram (a barra é 25%), e 11 deles passaram por não confiar numa IA falando com paciente. A resposta não é baixar preço: é o piloto medido, um depoimento autorizado e a oferta v2 testada com 10 convidados reais (`/founder-offer` refeito com dados reais e `/founder-launch`).

O Consultório Aberto é uma recepcionista com IA no WhatsApp que responde, marca no Google Agenda e lembra pacientes, no mesmo número, com o dono aprovando cada resposta no começo. É para profissionais de saúde e bem-estar que atendem sozinhos; piloto com um quiropraxista em Florianópolis.

Os números (projeção, valores em R$): cada cliente deixa R$ 227,70 por mês (81%); equilíbrio com 6 clientes; ano 1 com lucro operacional de R$ 17.623 se o ritmo de 1 a 30 clientes se confirmar, sem salário do fundador.

**Onde concordaram:** painel e conselho (3 FUND IF, média 5) apontam o mesmo bloqueio, confiança sem prova. Ambos pedem ver funcionando com os próprios dados e um colega que use. **Onde discordaram:** o conselho de Ofertas quer garantia de resultado; a decisão foi teste de 14 dias sem garantia extra até o piloto medir algo garantível. O de Produto quer um plano só; ficou em dois à venda (Essencial e Agenda).

**Maior risco:** ninguém pagar depois do teste. Plano: só abrir convites com o piloto medido; linha de sucesso escrita (6 de 10 conectam, 3 pagam); se ficar abaixo, mudar oferta ou nicho antes de gastar.

**Para começar:** caixa de R$ 5.863 até se pagar (CFO). Primeiro teste: 10 convites de fundador com metade a R$ 247 e metade a R$ 297 no Agenda (`launch.md`).

**Esta semana:** fechar com o piloto as pendências (perguntas 10 e 12, intervalos da agenda) e os templates de lembrete na Meta, para ligar o piloto em "aprovar antes de enviar" até 08/12.

O painel é de compradores simulados e os números são projeções; clientes e cotações reais confirmam. Não é aconselhamento financeiro, jurídico ou fiscal.

## What the board said

Memos em `board/offers.md`, `board/monopoly.md`, `board/product.md`; brief em `board/brief.md`. As lentes resumem frameworks publicados; os membros não falam por seus autores.

### Voto

**3 FUND IF, 0 PASS.** Notas: Ofertas 5, Monopólio 4, Produto 6. Média **5,0**.

### Riscos que mais de um membro levantou (primeiro)

1. **Confiança sem prova** (os três): zero pagantes, zero depoimentos, painel simulado com 0 de 18 e confiança como motivo de 11. Sem o piloto medido, não há o que mostrar.
2. **Vender o que não existe** (Ofertas, Produto): Pro (recuperação, lista de espera) e Clínica (multiprofissional) ainda não construídos.
3. **Fundador como gargalo e canal** (Monopólio, Produto): só convite, 3 configurações por semana, sem canal repetível.
4. **Diferencial copiável** (Monopólio, Ofertas): aprovar antes, preço aberto e configuração assistida são operação, não barreira.

### Condições (checklist para o resto do pacote)

- [ ] Piloto medido antes de abrir convites: tempo até a primeira resposta aprovada, primeiro agendamento sem o dono digitar, tempo de resposta (launch.md, semanas até 16/01).
- [ ] Ao menos 1 depoimento ou caso numérico do piloto, com autorização escrita, antes dos convites a colegas.
- [x] Conta mensal com a Meta somada na página de preços e na demonstração (pricing.md, landing-brief.md seção 8).
- [x] Sem taxa de implantação; testar sem pagar antes (pricing.md).
- [x] **Só vender o que está construído:** à venda agora apenas Essencial e Agenda; Pro e Clínica aparecem em /precos com preço e "em breve", sem assinatura até as funções existirem (pricing.md, decisão de linha).
- [ ] Nicho estreito primeiro: saúde e bem-estar solo, começando por quiropraxia e acupuntura via indicação do piloto, até 10 pagantes antes de abrir salões e estúdios (marketing.md).
- [ ] Definir o momento de valor dentro do teste (primeiro paciente agendado sem o dono digitar) e medir quantos testes chegam nele.
- [ ] Nomear o ativo que cresce com o uso (candidato: perguntas sem resposta viram base aprovada por especialidade, pesquisa 09 #5) e construí-lo depois do piloto.
- [ ] Um canal além do fundador (associação de quiropraxia/acupuntura ou indicação com incentivo) com custo por cliente estimado, antes de passar de 10 clientes.
- [ ] Refazer o painel simulado com o pitch v2 só como checagem; a decisão vem dos 10 convites reais (launch.md).
- [ ] Primeiros 6 pagantes (equilíbrio do CFO) antes de investir em novo nicho.

### Onde discordaram

- Ofertas quer **garantia de resultado** ("se não marcar X, não paga"); a decisão de preço preferiu o teste de 14 dias sem garantia extra, por custo e dúvida jurídica. Fica em aberto até o piloto medir um resultado que se possa garantir.
- Monopólio duvida da **durabilidade** mesmo com execução boa; Produto acha que a experiência bem feita no primeiro uso basta para o começo. Os dois concordam que o piloto decide.
- Produto pede **um plano e uma promessa**; a decisão manteve quatro planos no código e dois à venda, como meio-termo sem migração de banco.

### A versão mais forte que o conselho enxerga

Não é "recepcionista de IA para pequenos negócios". É: **a recepção de WhatsApp para quiropraxistas, acupunturistas e terapeutas que atendem sozinhos, configurada por quem entende a rotina deles, que marca no Google Agenda sem o dono digitar e prova isso no primeiro dia do teste.** Um nicho, um plano principal (Agenda), uma promessa medida no piloto e contada por um colega. Ampliar para salões e clínicas só depois de 10 pagantes no nicho. É mais estreita que a proposta original, de propósito.

### Re-checagem rápida (30/11/2026): implantação R$ 497, sem teste grátis

Sem novos memos; leitura das três lentes sobre a mudança de preço do dono.

- **Ofertas:** cobrar implantação é coerente quando ela tem entregável claro (configuração por áudio, histórico importado, simulador conferido, prazo). Sem teste, a oferta precisa de reversão de risco: **garantia da implantação** (devolve se não estiver atendendo no prazo). Nota 5 → 5; sobe para 6 com a garantia.
- **Monopólio:** a implantação feita por nós é o começo do ativo que cresce (base de respostas por especialidade). Cobrar por ela é defensável. Nota 4 → 4.
- **Produto:** mostrar mais recursos, inclusive "em breve", só funciona se o "em breve" estiver sempre marcado e o topo continuar com uma promessa. Quatro planos visíveis aumentam a escolha; o destaque continua no Agenda e a entrada no Essencial. Nota 6 → 6.
- **Voto:** 3 FUND IF (média 5,0), mesmas condições. Nova condição: **a página nunca mostra recurso não construído sem "em breve"**, e a implantação tem prazo e entregáveis escritos.
- **Painel de 30/11:** 0 de 20; confiança 15, preço 5; 15 citam a implantação. O bloqueio continua sendo confiança, agora somado ao pagamento adiantado.

## The competition

Pesquisa refeita em 25/11/2026 em páginas públicas, sem cadastro. Cada fato abaixo foi "lido em 25/11/2026" na página linkada; "não verificado" = página bloqueada, sem preço ou só fonte secundária. Tabela completa em `competitors.csv`. Base anterior: `docs/research/04-concorrentes-ui-free-tiers.md` (24/11/2026).

### Mapa (ordenado por proximidade)

| Concorrente | Tipo | Preço do item comparável (1 profissional, WhatsApp + IA) | Frase de posicionamento |
|---|---|---|---|
| [JaAtende](https://www.asaas.com/c/xa5apw80kv4zeih4) | direto | R$ 397/mês (1 profissional); R$ 497 (2). Só página de cobrança Asaas, secundário | n/d |
| [Cloudia](https://www.cloudia.com.br/) | direto | mascarado ("--"); "a partir de R$ 500" só em reclamação (pesquisa 04) | "Sua clínica pode estar perdendo pacientes sem perceber" |
| [Botconversa](https://www.botconversa.com.br/) | direto (genérico) | R$ 189 Starter; R$ 199 Pro + API Oficial (anual) | "Seu WhatsApp atendendo, qualificando e vendendo 24 horas por dia" |
| [GPT Maker](https://gptmaker.ai/) | direto (genérico) | R$ 147 / R$ 497 / R$ 997 | texto da página corrompido: não verificado |
| [Zaia](https://zaia.app/) | direto (genérico) | R$ 250 por slot (R$ 125 no anual) | "Infraestrutura para rodar um negócio de Agentes de IA" |
| [Clinicorp](https://www.clinicorp.com/) | indireto | R$ 149,90 / R$ 369,90 (sistema); IA sob consulta | "O melhor software odontológico com IA para clínicas e consultórios" |
| [Simples Dental](https://www.simplesdental.com/planos-e-precos) | indireto | R$ 149,90 / 249,90 / 349,90 (de-preço); secretária IA à parte, sem preço | n/d |
| [iClinic](https://iclinic.com.br/precos/) | indireto | R$ 99 a R$ 299 por profissional; IA "inclusa", sem secretária no WhatsApp descrita | "Um plano para cada momento da sua clínica" |
| [Kommo](https://www.kommo.com/br/preco/) | indireto | US$ 20 / 30 / 45 por usuário; agente IA do Avançado em diante | n/d |
| [Tidio](https://www.tidio.com/pricing/) | indireto | US$ 33 / a partir de US$ 63 | n/d |
| [Trinks](https://www.trinks.com/) | indireto | preço não exibido | "Encontre e agende serviços de beleza e bem-estar." |
| Substitutos | | secretária, WhatsApp Business, agenda manual | n/d |

Não verificados nesta rodada: Feegow, Zenvia, Blip, Agendor, Secretaria.io (só Hotmart, sem preço na busca), Dr. IAgenda (página bloqueada). Dealism citado em busca a R$ 39/mês (secundário, não aberto).

### Faixa de preço do item comparável (plano de entrada, 1 profissional, WhatsApp + IA, mensal)

Itens: GPT Maker R$ 147, Botconversa R$ 199, Zaia R$ 250, JaAtende R$ 397 (secundário).
- Baixo: R$ 147. Mediana: cerca de R$ 225. Alto: R$ 397 (R$ 497 a R$ 800 em IA de clínica: Cloudia/Cliniq, secundário, pesquisa 04).
- Nossos R$ 197/297/497/697: o plano de entrada fica na mediana, os demais acima do mercado verificado. Sistemas de gestão (iClinic R$ 99 a R$ 169) não são comparáveis: sem secretária IA no WhatsApp.

### Taxa de implantação, teste e profissional adicional no mercado

| Concorrente | Implantação | Teste | Profissional/usuário adicional |
|---|---|---|---|
| Cloudia | não encontrado; implantação feita por eles (pesquisa 04) | não encontrado | Pro inclui 5 atendentes; extra não informado |
| Botconversa | "Sem taxa de adesão e sem fidelidade" | sem teste; reembolso 7 dias (mensal) ou 30 (anual) | Starter até 5; Pro ilimitados; sem preço |
| GPT Maker | não encontrado | 7 dias grátis | agentes e operadores fixos por plano; sem preço de extra |
| Zaia | não encontrado | 7 dias sem cartão | slot extra pelo mesmo preço por slot |
| Clinicorp | não encontrado; migração em 3 dias úteis (pesquisa 04) | só "demonstração gratuita" | usuários "ilimitados"; sem preço |
| Simples Dental | não encontrado | 7 dias sem cartão | não encontrado |
| iClinic | nenhuma ("livre de taxas de entrada"); migração grátis | 5 dias sem cartão | preço é por profissional; acima de 5, orçamento |
| JaAtende | "Setup grátis na promoção" (implica taxa fora dela) | não encontrado | 2º profissional no plano Clínica; do 3º, sob proposta |
| Kommo | não encontrado | 14 dias sem cartão | por usuário, US$ 20 a 45 |
| Tidio | não encontrado | 7 dias | até 10 assentos; sem preço de extra |
| Trinks | não encontrado | 5 dias | não encontrado |

Leitura para o preço: ninguém verificado cobra implantação aberta; o padrão é "sem taxa" e teste de 5 a 14 dias (nosso teste de 14 dias fica no topo). Profissional adicional é cobrado por profissional nos sistemas de gestão (R$ 99 a R$ 299) e vira "sob proposta" nas ofertas de IA; preço aberto por profissional extra seria diferencial.

### Mapa de posicionamento (texto)

Eixo 1: especialista em saúde (esquerda) a genérico (direita). Eixo 2: preço aberto e autoatendimento (baixo) a cotação comercial (alto).

- Cloudia: saúde, cotação, implantação feita por eles (alto, esquerda).
- Clinicorp, Simples Dental: saúde odonto, IA como módulo à parte (alto/médio, esquerda).
- iClinic, Trinks: gestão, sem IA de conversa (médio, esquerda).
- Botconversa, GPT Maker, Zaia, Kommo, Tidio: genéricos, preço aberto, cliente monta o fluxo (baixo, direita).
- JaAtende: saúde, preço aberto, mas só link de cobrança e sem site localizado (baixo/médio, esquerda).
- Espaço vazio: negócio pequeno de hora marcada, preço aberto, implantação assistida, IA pronta para agendar.

### Queixas públicas (1 a 3 estrelas / reclamações)

Limite: o Reclame Aqui bloqueou a leitura direta (HTTP 403). Contagens abaixo vêm dos títulos de reclamações achados em busca em 25/11/2026 (amostra, não o total). Nenhuma página da Capterra ou do Google Play foi localizada para estas empresas. Citações literais = títulos das reclamações.

**Cloudia** (sem nota; 13 reclamações jan-jun/2026, resposta média 4 dias; [lista](https://www.reclameaqui.com.br/empresa/cloudia/lista-reclamacoes/))
1. Implantação lenta ou não entregue: 4. "Serviço de Secretária por IA não entregue após um mês e suporte demorado no WhatsApp" ([link](https://www.reclameaqui.com.br/cloudia/servico-de-secretaria-por-ia-nao-entregue-apos-um-mes-e-suporte-demorado-no-whatsapp_st_d2mZjR_3GbO1H/)); "Cloudia: Falta de Retorno e Múltiplos Erros na Implementação" ([link](https://www.reclameaqui.com.br/cloudia/cloudia-falta-de-retorno-e-multiplos-erros-na-implementacao_dw1wSJKJjEha1cH7/)).
2. Suporte demorado: 3. "Cloudia com erros no fluxo e informações incorretas, suporte demorado e cliente insatisfeito" ([link](https://www.reclameaqui.com.br/cloudia/cloudia-com-erros-no-fluxo-e-informacoes-incorretas-suporte-demorado-e-cliente-insatisfeito_pxkcw1IdoDBKprsi/)).
3. Robô errando informação: 2 (fino). "Problemas recorrentes no funcionamento do robô da Cloudia" ([link](https://www.reclameaqui.com.br/cloudia/problemas-recorrentes-no-funcionamento-do-robo-da-cloudia_g6-H9TlpQxSmSKF0/)).
4. Reembolso recusado: 1 (fino). "...não entrega o serviço, não dá suporte e se recusa a devolver o dinheiro" ([link](https://www.reclameaqui.com.br/cloudia/empresa-de-ia-para-consultorios-nao-entrega-o-servico-nao-da-suporte-e-se-recusa-a-devolver-o-dinheiro_u2gZwd5NzZL_0x-C/)).

**Clinicorp** (nota 8,3 de 10, resposta média 9 dias; [lista](https://www.reclameaqui.com.br/empresa/clinicorp/lista-reclamacoes/))
1. Suporte ruim ou lento: 4. "Indignação com Suporte Precário e Módulo de Negativação Ineficiente - Clinicorp" ([link](https://www.reclameaqui.com.br/clinicorp/indignacao-com-suporte-precario-e-modulo-de-negativacao-ineficiente-clinicorp_WlzRqE6qLL7D4pN1/)).
2. Falha de sistema/atualização: 1 (fino). "Atualização repentina interrompeu o acesso ao sistema em computadores mais antigos" ([link](https://www.reclameaqui.com.br/clinicorp/atualizacao-repentina-interrompeu-o-acesso-ao-sistema-em-computadores-mais-antigos_aMj9oeZK3zjECMrJ/)).

**Botconversa** (sem nota localizada)
1. Instabilidade e bot que falha: 3. "Problemas constantes com o bot de conversa" ([link](https://www.reclameaqui.com.br/botconversa/problemas-constantes-com-o-bot-de-conversa_VnN6ed5Me9-rIsEg/)); "Decepção Após Atualização do Sistema" ([link](https://www.reclameaqui.com.br/botconversa/decepcao-apos-atualizacao-do-sistema_7Sh50ff-m8lmJk61/)).
2. Arrependimento de compra: 1 (fino). "se fosse hoje eu nao compraria o bot conversa" ([link](https://www.reclameaqui.com.br/botconversa/se-fosse-hoje-eu-nao-compraria-o-bot-conversa_Wp7JcqT0DCft6nUT/)).
3. Propaganda enganosa: 1 (fino) ([link](https://www.reclameaqui.com.br/botconversa/propaganda-enganosa_HnzALqU48td68wfP/)).

iClinic: nota 6,4 e 79 reclamações (pesquisa 04, 24/11/2026; não reaberto). GPT Maker, Zaia, JaAtende, Kommo, Tidio, Trinks: não verificado.

Temas, em ordem: (1) implantação lenta ou não entregue, (2) suporte demorado, (3) robô errando ou instável.

### A lacuna

Há lacuna, e é a mesma da rodada anterior, agora com preços relidos: quem atende sozinho num negócio de hora marcada encontra IA de clínica por cotação com implantação reclamada (Cloudia), chatbot genérico para montar sozinho (Botconversa, GPT Maker, Zaia) ou gestão sem secretária IA (iClinic). JaAtende é o mais próximo (preço aberto, 1 profissional), mas sem site localizado. Ninguém verificado combina preço aberto, implantação assistida e IA já pronta para agendar. Continua hipótese a validar com clientes fora da saúde.

### A ameaça

Cloudia, Botconversa e Clinicorp podem lançar um plano "solo" barato; Botconversa já tem R$ 199 com API oficial. Defesa: implantação assistida (maior queixa do mercado), "aprovar antes de enviar", preço fechado com profissional extra aberto e foco em negócio pequeno.

## The buyer panel

**0 buy · 20 pass** (0% buy) out of 20 simulated buyers. Seed 275747, so the same cards can be dealt again.

These are simulated buyers, not customers. Use this to find objections and weak spots, then confirm the big ones with real people before you spend.

### By segment

| group | buyers | buy rate |
| --- | ---: | ---: |
| Clínica ou espaço com 2 a 4 profissionais e secretária (faturamento mensal em R$) | 5 | 0%  (thin) |
| Autônomo de saúde e bem-estar que atende sozinho (faturamento mensal em R$) | 9 | 0% |
| Dono de salão, estúdio ou estética pequeno (faturamento mensal em R$) | 6 | 0%  (thin) |

### By buying behaviour

| group | buyers | buy rate |
| --- | ---: | ---: |
| Caçador de preço | 3 | 0%  (thin) |
| Responde tudo pelo celular | 5 | 0%  (thin) |
| Compra por indicação | 3 | 0%  (thin) |
| Desconfiado de robô | 4 | 0%  (thin) |
| Tem secretária ou ajudante | 3 | 0%  (thin) |
| Ama ferramenta nova | 2 | 0%  (thin) |

### By income

| group | buyers | buy rate |
| --- | ---: | ---: |
| $36,000 and up | 7 | 0%  (thin) |
| under $17,000 | 6 | 0%  (thin) |
| $17,000 to $36,000 | 7 | 0%  (thin) |

### Why they pass

| reason | buyers | in their words |
| --- | ---: | --- |
| trust | 15 | "Tenho duas clínicas de conhecidos que nunca ouvi falar disso. Com a secretária e mais dois profissionais, eu não troco o WhatsApp por uma IA que ninguém usa ainda, e ainda pago R$ 497 de implantação sem testar antes." (P001) · "Eu não compro nada que eu não tenha visto funcionando por alguém da minha área. Essa IA mexe com a agenda e com a conversa dos meus pacientes, e a oferta não me mostra nenhum colega usando." (P003) |
| price | 5 | "R$ 297 por mês mais R$ 497 de implantação é muito para mim. Ganho pouco e ainda não sei se o robô vai funcionar com os meus pacientes, então não pago isso adiantado." (P002) · "Eu já pago alguém para responder o WhatsApp e a conta de R$ 297 por mês mais R$ 497 de implantação pesa demais para o que sobra no mês. Não sei se a IA vai responder direito o que as minhas clientes perguntam." (P005) |

### Why they buy

| reason | buyers | in their words |
| --- | ---: | --- |

### What would flip a no

- Ver três clínicas parecidas com a minha usando há pelo menos 3 meses, com o relatório mostrando desmarcações recuperadas de verdade, e poder cancelar se não funcionar.
- Um teste grátis de algumas semanas, ou um plano de uns R$ 97 a R$ 147 sem implantação cobrada.
- Uma colega de profissão que eu respeito me indicar e me mostrar as conversas reais dela funcionando por umas semanas.
- Ver funcionando com meus próprios dados e poder aprovar cada resposta antes de sair, por um período de teste sem pagar a implantação de R$ 497.
- Um teste de algumas semanas sem a implantação de R$ 497, mostrando que as clientes não percebem a diferença e que a agenda cresceu.
- Ver funcionando antes de pagar: uma semana de teste com os meus horários e um reembolso se eu não gostar.
- Testar no simulador com os meus dados e ver, por algumas semanas, que ela não erra nenhum horário nem preço e que os pacientes não percebem que é robô.
- Um colega de profissão que eu conheço usando há alguns meses e dizendo que o relatório mostrou dinheiro recuperado de desmarcações de verdade. Com indicação e sem a taxa de implantação, eu consideraria o plano Essencial.
- Ver uma conversa real de uma clínica parecida, sem cara de robô, e poder aprovar cada resposta antes de sair durante o primeiro mês.
- Testar no simulador com os meus dados, ver ela responder certo as perguntas de preço e horário, e poder aprovar cada resposta antes de sair por um tempo sem pagar a implantação.
- Uma explicação clara e por escrito de onde os dados ficam, quem tem acesso e como apago ou exporto as conversas de um paciente, e um período de uso com a aprovação de cada resposta por mim.
- Testar no simulador com os meus dados e ver que ela remarca um paciente sem ninguém notar, e que eu consigo aprovar cada resposta antes de sair.

20 buyers gave all four price answers. Run founder-pricing's van_westendorp.py on the answers folder.

## Pricing

Substitui a decisão de 25/11 (sem implantação, 14 dias grátis). O dono decidiu: **implantação R$ 497 uma vez, sem teste grátis, paga desde o primeiro mês**. Este arquivo registra a decisão, o que o painel simulado disse sobre ela e como reduzir o atrito sem mudar o preço. Valores em R$ (as ferramentas imprimem "$").

### 1. A tabela

| Plano | Mensal | Conversas/mês | Excedente | Profissionais | À venda |
|---|---:|---:|---:|---|---|
| Essencial | R$ 197 | 300 | R$ 0,40 | 1 | sim (entrada) |
| Agenda | R$ 297 | 500 | R$ 0,40 | 1 | sim (destaque) |
| Pro | R$ 497 | 1.000 | R$ 0,35 | 1 | em breve |
| Clínica | R$ 697 | 1.000 (+250 por profissional extra) | R$ 0,35 | 2 incluídos; +R$ 147/mês cada | em breve |

- **Implantação:** R$ 497, uma vez, em qualquer plano. Inclui configuração feita com o dono a partir de um áudio, importação do histórico de conversas e ajuste no simulador.
- **Sem teste grátis.** Sem fidelidade: cancela quando quiser e usa até o fim do mês pago.
- **Meta:** paga pelo cliente direto à Meta. Exemplo: 400 conversas no mês ≈ R$ 55.
- Fonte única dos valores mensais: `packages/core/src/plans.ts`. A implantação ainda não está em código (ver "Onde entra").

### 2. O que o painel simulado disse (20 compradores, 30/11/2026)

- **0 compram, 20 passam** (v2, 25/11: 0 de 18). Motivos: confiança 15, preço 5.
- **15 de 20 citaram a implantação de R$ 497**; 11 de 20 pediram teste, reembolso ou período de aprovação. Ex.: "R$ 297 por mês mais R$ 497 de implantação é muito para mim... não pago isso adiantado." (P002)
- Van Westendorp: faixa aceitável **R$ 97,63 a R$ 295,77**; indiferença R$ 149,41. Medianas: barato R$ 127, caro R$ 247, caro demais R$ 350.
- Leitura: Essencial (R$ 197) dentro da faixa; Agenda (R$ 297) no limite de cima. A implantação soma ao "caro": o primeiro pagamento do Agenda é R$ 794 (R$ 297 + R$ 497), mais que o dobro do "caro demais" mediano.
- Compradores simulados exageram objeção de preço de entrada e não preveem conversão. Serve para saber o que responder, não para decidir.

### 3. Recomendação (sem mudar o preço do dono)

1. **Garantia da implantação:** "Se em 7 dias úteis depois do seu áudio o assistente não estiver atendendo, devolvemos os R$ 497." Custo esperado baixo (a configuração é nossa); ataca a objeção n.º 1. **Precisa de decisão do dono.**
2. **Ver antes de pagar:** na conversa de convite, mostrar o simulador respondendo com o serviço e o preço do próprio profissional (cadastro rápido feito pelo fundador). Já é o que o painel pede ("ver funcionando com meus próprios dados"). Custo: 15 minutos do fundador.
3. **Aprovar antes de enviar como recurso padrão do primeiro mês**, apresentado como controle, não como "fase". Responde a "e se errar?".
4. **Implantação em 2x sem juros** (cartão ou Pix). Primeiro pagamento do Essencial cai de R$ 694 para R$ 445,50. **Precisa de decisão do dono.**
5. Na página, ancorar o primeiro mês do **Essencial: R$ 197 + R$ 497**. Não usar "de R$ X por R$ Y".

### 4. Teste com compradores reais

Nas 10 primeiras conversas de convite: metade com garantia da implantação, metade sem (se o dono aprovar a garantia). Medir quem paga a implantação. Linha de sucesso: 3 de 10 pagam. Abaixo disso, revisar a implantação antes de mexer na mensalidade.

### Onde entra

`packages/core/src/plans.ts` (adicionar `SETUP_FEE_CENTS = 49_700` e remover o teste), `apps/site` (/precos, FAQ, landing via `landing-copy.md`), `docs/spec/01` (linha "Não há taxa de implantação" e teste de 14 dias) e `docs/legal` (termos: implantação e ausência de teste). Fora deste PR: aqui só `founder/`.

## The offer

Revisão com as decisões do dono de 30/11 (implantação R$ 497, sem teste grátis, mais recursos na vitrine, incluindo "em breve"). Base: painel simulado de 30/11 (`panel/results.md`: 0 de 20; confiança 15, preço 5; 15 citam a implantação), `pricing.md`, `cfo.md`. Método: lente de Ofertas (`founder-board/lenses.md`), resumo de framework publicado.

### Problemas do comprador que a oferta precisa resolver (do painel)

1. "Pago R$ 497 antes de ver funcionar." (15 de 20)
2. "E se ela inventar preço ou marcar errado?"
3. "Ninguém da minha área usa."
4. "Meus pacientes contam coisas pessoais (LGPD)."
5. "Quanto vou pagar no total, com a Meta?"
6. "Já tenho alguém respondendo / já uso WhatsApp Business."

### A oferta: "Recepção no seu WhatsApp, pronta em 7 dias úteis"

- **Núcleo:** assistente no seu número que responde a qualquer hora, marca, remarca e cancela no Google Agenda, lembra 1 dia e 2 horas antes, entende áudio, oferece a vaga da lista de espera e controla saldo de pacotes. Plano Essencial R$ 197 (entrada) ou Agenda R$ 297 (destaque).
- **Implantação R$ 497 (uma vez), com entregáveis claros:** configuração feita por nós a partir do seu áudio; importação do histórico de conversas; serviços, preços e horários conferidos no simulador com você; pronto em até 7 dias úteis depois do áudio (meta a confirmar no piloto).
- **Controle:** modo "aprovar antes de enviar" ligado no começo; você desliga quando quiser. Assume qualquer conversa com um toque.
- **Prova sem teste grátis:** antes de pagar, você vê o simulador respondendo com o seu serviço e o seu preço (15 minutos na conversa de convite).
- **Resultado visível:** relatório com conversas fora do horário respondidas, agendamentos feitos e dinheiro recuperado de desmarcações.
- **Sem fidelidade.** Indicação: quem indica um colega que assina ganha benefício (valor a definir pelo dono).
- **Urgência verdadeira:** entrada por convite; poucas implantações por semana (suposição: 3).

### Ajustes recomendados (precisam do dono)

| # | Ajuste | Por quê | Custo |
|---|---|---|---|
| 1 | **Garantia da implantação**: não está atendendo em 7 dias úteis, devolvemos os R$ 497 | Objeção n.º 1 do painel; troca "teste grátis" por risco nosso no que controlamos | Baixo: a configuração é nossa |
| 2 | Implantação em 2x sem juros | Primeiro pagamento menor sem baixar preço | Caixa um mês depois |
| 3 | Demonstração com os dados do profissional antes do pagamento | 8 de 20 pediram ver com os próprios dados | 15 min do fundador |
| 4 | Benefício de indicação concreto (ex.: um mês grátis para quem indica) | 3 de 20 citam colega ou indicação | 1 mensalidade por cliente indicado |

### Equação de valor (1 a 10, estimativa)

| Elemento | v2 (25/11) | v3 (30/11) | O que move |
|---|---:|---:|---|
| Resultado desejado | 6 | 7 | mais recursos visíveis (lista de espera, pacotes, relatório de dinheiro recuperado) |
| Probabilidade percebida | 6 | 5 | sem teste grátis; sobe para 6-7 com garantia da implantação e demonstração com dados próprios |
| Tempo até o resultado | 6 | 6 | prazo de 7 dias úteis na implantação |
| Esforço e sacrifício | 7 | 5 | R$ 497 de entrada; sobe com 2x e garantia |

### Re-teste

Painel rodado em 30/11 com o pitch v3 (`pitch.md`; v2 em `pitch-v2.md`): 0 de 20. A garantia e a demonstração não foram testadas no painel; o teste certo são os 10 convites reais (`launch.md`).

### Conformidade

"Em breve" sempre marcado. Sem promessa de mais pacientes, faturamento ou resultado clínico. Sem depoimento, número ou logotipo que não exista. Não é parecer jurídico.

## The numbers

Revisão com as decisões do dono de 30/11/2026: **implantação de R$ 497 (uma vez), sem teste grátis**, Essencial R$ 197 como entrada. Valores em R$ (a ferramenta imprime "$"). "Cliente-mês pagante a day" = clientes pagantes no mês (dias por mês = 1). Fontes em `cfo-sources.md`. Projeção, não resultado. Não é aconselhamento financeiro, fiscal ou jurídico: um contador confere regime, pró-labore e impostos antes de qualquer dinheiro mudar de mão.

### Nota do CFO

- **Ticket médio:** R$ 250 (antes R$ 280). Com o Essencial como porta de entrada, a mistura tende a ficar entre R$ 197 e R$ 297. Suposição; medir com os 10 primeiros pagantes.
- **Margem mensal:** cada cliente deixa R$ 199,50 (80%) depois dos custos dele. Com 30 clientes, 64% depois de tudo. Equilíbrio: 6 clientes.
- **Implantação (calculada fora da ferramenta, que só aceita um preço por unidade):** R$ 497 por cliente novo; líquido R$ 465,19 (imposto ~6% e taxa de cobrança R$ 1,99). Mesmo ritmo (1 cliente no mês 1, 30 no mês 12, 30 clientes novos no ano): **R$ 13.956 no ano 1**. Custo real: 1 a 2 horas do fundador por cliente (tempo, não dinheiro).
- **Com a implantação, mesmo ritmo:** caixa necessário cai de R$ 6.145 para **R$ 4.397**; o gasto inicial volta no **mês 8** (sem implantação, mês 10); lucro operacional do ano 1 vai de R$ 13.731 para **R$ 27.688**.
- **Sem teste grátis:** some o custo de IA dos testes que não convertem (até 100 conversas, ~R$ 8 cada). Pouco dinheiro; o que importa é o efeito na conversão.
- **A linha a vigiar continua sendo o ritmo de entrada.** O painel simulado de 30/11 (20 compradores) não comprou nada e 15 de 20 citaram a implantação. A taxa só melhora o ano se não derrubar a conversão: com volume -20%, a parte mensal cai para R$ 8.225 e a implantação para ~R$ 11.165. Se o ritmo cair pela metade, o ano 1 fica no prejuízo da parte mensal e a implantação não cobre a diferença. Medir nos 10 primeiros convites antes de concluir.
- **Três jeitos de reduzir o risco sem mexer no preço:** 1. Garantia da implantação (devolve os R$ 497 se não estiver atendendo no prazo combinado): custo esperado baixo, ataca a objeção n.º 1. 2. Implantação em 2x sem juros. 3. Plano anual com implantação inclusa (antecipa caixa). As três precisam de decisão do dono.

## Unit economics: Consultório Aberto (assinatura mensal por cliente)

Every number below comes from the input file. Nothing is looked up or guessed.

### One cliente-mês pagante

| line | per cliente-mês pagante |
| --- | ---: |
| Price | $250.00 |
| IA + transcrição + mensagens utility, perfil médio 400 conversas (spec 07) | -$33.51 |
| Taxa de cobrança Asaas por boleto/Pix (spec 07, não verificada) | -$1.99 |
| Imposto sobre receita, Simples Nacional ~6% de R$ 250 (estimativa, confirmar com contador) | -$15.00 |
| **Contribution** (what each cliente-mês pagante leaves to pay the fixed costs) | **$199.50** (80%) |

### The margin that matters

Fixed costs: $1,150 a month (Outros custos fixos: domínio, e-mail, monitoramento (spec 07, US$ 100 a R$ 5,50) $550, Servidor Postgres próprio + backup R2 (estimativa, sem cotação) $300, Contador (estimativa, sem cotação) $300).

- **Break-even: 6 cliente-mês pagantes a day.** Below that you lose money every month.
- **Profit margin at your plan** (30 a day): **64%** of every sale, after every cost.
- Capacity: 60 a day.

### Year 1, month by month (mensalidade apenas; implantação na última coluna)

| month | cliente-mês pagantes a day | revenue | profit | cumulative (after $3,540 startup) | cumulative com implantação |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 | $250 | -$950 | -$4,490 | -$4,025 |
| 2 | 2 | $500 | -$751 | -$5,242 | -$4,311 |
| 3 | 3 | $750 | -$552 | -$5,793 | -$4,397 |
| 4 | 4 | $1,000 | -$352 | -$6,145 | -$4,284 |
| 5 | 6 | $1,500 | $47 | -$6,098 | -$3,307 |
| 6 | 8 | $2,000 | $446 | -$5,652 | -$1,930 |
| 7 | 10 | $2,500 | $845 | -$4,807 | -$155 |
| 8 | 13 | $3,250 | $1,444 | -$3,364 | $2,684 |
| 9 | 16 | $4,000 | $2,042 | -$1,322 | $6,122 |
| 10 | 20 | $5,000 | $2,840 | $1,518 | $10,823 |
| 11 | 25 | $6,250 | $3,838 | $5,356 | $16,987 |
| 12 | 30 | $7,500 | $4,835 | $10,191 | $24,148 |

- **Year 1 operating profit: $13,731** on $34,500 of revenue (com implantação: $27,688).
- After the $3,540 startup spend: $10,191 (com implantação: $24,148).
- Startup money earned back: month 10 (com implantação: month 8).
- Cash you need before it pays for itself: **$6,145** (com implantação: $4,397).

### What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 64% | 6 | $13,731 |
| Price -10% | 61% | 7 | $10,281 |
| Volume -20% | 61% | 6 | $8,225 |
| Unit costs +15% | 61% | 6 | $12,686 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.

## Marketing

Base: `panel/results.md` (simulado: 0 de 18 compram; confiança 11, hábito 4, preço 3), `competitors.md` (relido em 25/11/2026), `offer.md`, `pricing.md`, `cfo.md`. Nenhum dado real de compra. Nome decidido pelo dono: **Consultório Aberto**. Briefing da landing page em `landing-brief.md`.

### Posicionamento

Modelo: Para <segmento>, que <problema>, <negócio> é a <categoria> que <lacuna>, ao contrário de <alternativa>.

1. Para o profissional de saúde e bem-estar que atende sozinho e perde paciente porque não consegue responder o WhatsApp durante o atendimento, o Consultório Aberto é a recepcionista com IA que responde e marca no seu Google Agenda, no mesmo número, começando com você aprovando cada resposta, ao contrário dos chatbots que você precisa montar sozinho e vigiar.
2. Para quem já responde tudo pelo celular, o Consultório Aberto é a recepção que marca no seu Google Agenda enquanto você atende, configurada com você em um áudio, ao contrário das IAs de clínica vendidas por cotação e com implantação demorada.
3. Para o dono de negócio de hora marcada, o Consultório Aberto transforma conversa em horário marcado sem trocar seu número, ao contrário de sistemas de gestão com IA vendida à parte.

**Recomendada: a 1.** Ataca o motivo n.º 1 dos "não" do painel (confiança: 11 de 18), diz o resultado em palavras do comprador e casa com o nome (consultório). O segmento-alvo inicial é saúde e bem-estar solo (quiropraxia, acupuntura, fisioterapia, psicologia, nutrição), porque o piloto e as indicações vêm dali; salão e estética ficam para depois do piloto. O painel não mostrou segmento que compra mais (todos 0%), então a escolha é pelo canal de indicação, não por dado de compra. Suposição registrada.

**Frase curta (título):** "Seu WhatsApp responde e marca na sua agenda enquanto você atende."
**Linha de apoio:** "No mesmo número. Nada sai sem você aprovar, até você querer."

### Canais (começar com 2)

| Canal | Por que serve | Custo | Como saber que funcionou |
|---|---|---|---|
| Indicação do piloto e de colegas de profissão | O painel repetiu "só compro se um colega usar" (P003, P014); confiança é o bloqueio | Tempo | Demonstrações marcadas por indicação |
| Conversa de demonstração ao vivo (o profissional manda mensagem para um número de teste com dados fictícios) | Mostra o produto respondendo; responde a "quero ver antes" | Tempo; número de teste | Quem pede o convite depois da demonstração |
| Instagram do fundador (bastidores e conversas de exemplo com dados fictícios) | Profissionais autônomos estão lá | Tempo | Mensagens diretas pedindo demonstração |

Fora por enquanto: anúncio pago (sem verba e sem prova), Google Ads, TikTok, compra de listas. Reavaliar com 10 pagantes.

### Calendário (dia 0 = abertura do convite após o piloto; datas relativas)

| Dia | Canal | Ação e mensagem |
|---|---|---|
| -14 | Campo | 5 conversas com profissionais indicados pelo piloto: "o que acontece com a mensagem que chega enquanto você atende?" |
| -12 | Campo | Mais 5 conversas; anotar objeções literais |
| -10 | Instagram | Post: o problema ("mensagem sem resposta às 21h") |
| -7 | Site | Landing nova no ar (briefing em `landing-brief.md`) com "Pedir convite" |
| -5 | Instagram | Vídeo: conversa de exemplo com dados fictícios, aprovação com um toque |
| -3 | Campo | Demonstração ao vivo para 3 interessados |
| 0 | Todos | Abertura dos convites (até 3 configurações por semana) |
| +1 a +7 | Instagram | Bastidores: como é a configuração por áudio |
| +3 | Campo | Pedir ao piloto 2 indicações |
| +7 | Instagram | Primeira semana do piloto, só com número real e autorização escrita |
| +10 | Campo | Demonstração para os indicados |
| +14 | Instagram | Perguntas que os profissionais fizeram |
| +16 | Campo | Revisar objeções e o teste de preço R$ 247 x R$ 297 |

Sem novidade: bastidores, pergunta da semana, uma regra do produto explicada ("preço vem do seu cadastro").

### Dez ganchos (cada um responde a uma objeção; só o que o produto faz)

1. "Você atende. Quem responde o WhatsApp?" (perder paciente)
2. "Aprove antes de enviar. Ou deixe automático." (confiança)
3. "Preço e horário vêm do seu cadastro, não da cabeça da IA." (erro)
4. "Seu número continua o mesmo." (trocar número)
5. "Veja ela respondendo com os seus dados antes de ligar." (quero ver antes)
6. "Você manda um áudio. A gente configura. Você aprova." (aprender sistema)
7. "Pronto em 7 dias úteis, ou devolvemos a implantação." (preço; só se o dono aprovar a garantia)
8. "A conta do mês, com a Meta, antes de você assinar." (custo total)
9. "Você assume a conversa com um toque." (pacientes preferem gente)
10. "A queixa do paciente fica só na conversa." (privacidade)

### Orçamento e teto de custo por cliente

Verba paga: **zero** até 10 pagantes (suposição conservadora; o dono não definiu verba). Teto calculado, não meta: contribuição de R$ 227,70 por cliente-mês (CFO) × 3 meses = **R$ 683** por cliente conquistado, enquanto não houver taxa de cancelamento medida.

### Três números por semana

1. Demonstrações feitas. 2. Testes com WhatsApp conectado. 3. Testes que viram pagantes no dia 15. Gatilho: duas semanas sem demonstração, ou 5 testes seguidos sem pagante, mudar a oferta ou o segmento.

### Regras

Sem depoimento, número, logotipo ou "antes e depois" que não exista. Frases do painel são pesquisa simulada, nunca citação de cliente. Sem prometer mais pacientes ou faturamento. Sem alegar ser pessoa. Saúde: sem promessa de resultado clínico. Parceria paga: avisar. Não é parecer jurídico.

### Revisão (30/11/2026): implantação paga, sem teste, vitrine maior

- **Frase curta (título) nova:** "Seu WhatsApp atende. Você cuida do paciente." Apoio: "Responde, marca e lembra no seu Google Agenda. A qualquer hora." Deck em `landing-copy.md`.
- **Posicionamento** continua o n.º 1, trocando "começando com você aprovando cada resposta" por "com aprovação antes de enviar, se você quiser".
- **Funil sem teste:** demonstração com os dados do profissional → convite aceito → implantação paga. Gatilho: 5 demonstrações seguidas sem implantação paga, revisar a garantia ou a implantação em 2x.
- **Canal previsto:** indicação com benefício (o recurso de indicação existe no produto); valor do benefício a definir pelo dono.
- **Teto de aquisição:** R$ 199,50 × 3 meses + R$ 465 líquidos da implantação = **R$ 1.064** por cliente, enquanto não houver cancelamento medido.

## Brand

Substitui a análise de nome de `docs/brand.md` (que escolheu "Consultório Aberto"). Nada foi renomeado no código ou nos documentos existentes. A decisão é do dono.

### Critérios

Fácil de falar ao telefone e de digitar; funciona para saúde e para outros negócios de hora marcada; não parece nome de concorrente (Cloudia, Clinicorp, Clinia, Simples Dental, Botconversa); não se passa por pessoa (por isso, sem nome próprio tipo "Lia" ou "Clara"); evitar "Zap" e "WhatsApp" no nome (marcas de terceiros).

### Dez candidatos

| # | Nome | Estilo | O que diz / som / risco | Sinal de domínio (24-25/11/2026) |
|---|---|---|---|---|
| 1 | **Recepviva** | inventado (recepção + viva) | recepção que está sempre viva. Fala-se "re-cep-VI-va", fácil de ouvir. Risco: parecido com Vivo (telecom) em classes 9/38; "Recep" fica estranho para alguns | .com.br e .com sem registro no RDAP |
| 2 | **Boa Vez** | evocativo | "sua vez", a vez de ser atendido. Soa simpático; ambíguo ("boa vez"?) | .com.br e .com sem registro |
| 3 | **Agenda Vai** | descritivo-curto | a agenda anda sozinha. Claro; parece frase | .com.br e .com sem registro |
| 4 | Combinado | evocativo | "combinado!" fecha o horário; ótimo de falar. Termo comum: registro difícil e domínio já ocupado | ocupado |
| 5 | Marcaí | evocativo | "marca aí"; domínio .com.br ocupado | ocupado |
| 6 | Sua Hora | evocativo | ótimo, mas ocupado | ocupado |
| 7 | Vezzap | invenção | livre, mas contém "Zap" (risco de marca alheia) | livre, descartado por "Zap" |
| 8 | Porta Aberta | evocativo | continuidade de "Consultório Aberto"; ocupado | ocupado |
| 9 | Hora Viva | evocativo | .com.br ocupado | .com.br ocupado |
| 10 | Prima (Agenda Prima) | evocativo | "prima" sugere confiança familiar; fraco para negócio | .com.br e .com sem registro (nome fraco) |

### Lista curta (3)

#### 1. Recepviva (recomendado)

- Significado: a recepção que não fecha, em uma palavra; conecta com o posicionamento "recepcionista virtual". Funciona para salão, clínica, estúdio.
- Risco: a semelhança com "Vivo" (telecom, muito conhecida) pode gerar oposição em classes 9, 38 ou 42; o advogado deve avaliar. "Viva" pode soar como "pessoa" para alguém, mas não alega ser humano.
- Domínio: `recepviva.com.br` e `recepviva.com` sem registro no RDAP/DNS em 25/11/2026. É apenas um sinal.

#### 2. Boa Vez

- Significado: "é a sua vez", atendido sem fila. Amistoso e amplo.
- Risco: nome comum em português, pouco distintivo; pode existir marca igual em outra classe.
- Domínio: `boavez.com.br` e `boavez.com` sem registro no RDAP/DNS. Apenas um sinal.

#### 3. Agenda Vai

- Significado: a agenda se mexe sozinha. Direto.
- Risco: descritivo ("agenda"), registro mais fraco; soa como frase, e o ".com.br" é longo.
- Domínio: `agendavai.com.br` e `agendavai.com` sem registro no RDAP/DNS. Apenas um sinal.

**Por que Recepviva:** é o único dos três que fala "recepção", a promessa do produto, e é inventado, o que ajuda na distintividade da marca. O risco maior (Vivo) precisa de parecer do advogado antes de gastar com logo. Se o advogado desaconselhar, o plano B é Boa Vez.

### Checagens que o dono precisa concluir

Nada abaixo foi confirmado por advogado e nada está registrado até o dono registrar. Isto não é parecer jurídico.

| Item | Como | Link |
|---|---|---|
| Marca no INPI | Busca por marca (pesquisa de anterioridade) pelo nome e variações fonéticas. Classes de Nice a verificar: 9 (software), 35 (secretariado, serviços de agendamento comercial), 38 (telecomunicações e mensagens), 42 (software como serviço). Confirmar as classes com o advogado | https://busca.inpi.gov.br |
| Domínio .com.br | Consulta no Registro.br | https://registro.br/tecnologia/ferramentas/whois/?search=recepviva.com.br |
| Domínio .com | Consulta de registro | https://lookup.icann.org/en/lookup?name=recepviva.com |
| Instagram | **Não consigo verificar usuário de rede social de forma confiável** (bloqueiam consulta automática). Abrir e ver se existe | https://www.instagram.com/recepviva/ |
| TikTok, YouTube, X | Idem | https://www.tiktok.com/@recepviva, https://www.youtube.com/@recepviva, https://x.com/recepviva |

Repetir os links trocando `recepviva` por `boavez` e `agendavai` para os outros dois. Sinal de domínio: consultei o RDAP do Registro.br e da Verisign e o DNS; "sem registro" não garante disponibilidade (pode estar em reserva, em liberação ou ser registrado no intervalo).

Confusão com concorrente: nenhum nome da lista curta é parecido com Cloudia, Clinicorp, Clinia, Simples Dental ou Botconversa.

### Promessa, slogans e voz

- **Promessa:** Cliente respondido na hora, horário marcado e você no controle.
- **Slogans (3):** 1. "A recepção que não deixa cliente sem resposta." 2. "Conversa no WhatsApp vira horário marcado." 3. "Você atende, a recepção responde."
- **Voz:** direta, acolhedora e segura (como em `docs/brand.md`). Não diz que é pessoa; apresenta-se como assistente virtual, no modo `assistant`.
  - Antes: "Assistente de IA no WhatsApp para profissionais de saúde autônomos."
  - Depois: "Cliente respondido no WhatsApp e horário marcado, mesmo enquanto você atende."

### Visual

Continuar com o `DESIGN.md` e a paleta de `docs/brand.md` (azul-petróleo `#0B6E7A`, laranja-atenção `#B8480F`, tinta `#13191C`; contrastes AA já medidos lá) para não refazer o painel. Tipografia: Figtree (OFL). Logo: brief novo em torno de "balão de conversa que vira horário/relógio"; evitar cruz, robô, faísca de IA, verde do WhatsApp, e qualquer semelhança com o logo da Vivo (roxo, "V" e "o"). Conceitos de IA são conceitos; o logo final passa por designer.

Cinco pontos de contato: página inicial, onboarding, confirmação ao dono, primeiro post, resposta à primeira reclamação; mesmo roteiro de `docs/brand.md`, trocando "paciente" por "cliente" e "consultório" por "negócio".

### Segunda rodada (25/11/2026)

A primeira lista não convenceu. Critério novo: soar como algo que o brasileiro já fala ao marcar horário, ser fácil de soletrar ao telefone, sem "IA", "bot" ou "zap".

Consultei o RDAP de uns 80 nomes. Quase toda palavra comum já tem dono: marquei, encaixe, vaguinha, marca aí, atendi, tá marcado (.com.br), pode deixar, até lá, agendinha, combinado. Sobraram, com .com.br e .com sem registro:

| Nome | O que diz | Ao telefone | Risco |
| --- | --- | --- | --- |
| **Marcadinha** | "tá marcadinha", carinho e certeza. Uma palavra, escreve como fala | "marcadinha, tudo junto" | Diminutivo pode soar pouco sério para clínica; INPI: palavra comum, registro fraco sem logo |
| **Ficou Marcado** | É a frase que o assistente diz ao fechar. A promessa no nome | "ficou marcado, tudo junto" | Longo (13 letras) para ícone; descritivo, marca mais fraca |
| **Já Tem Vaga** | A pergunta que o paciente faz e o produto responde | "já tem vaga" | Fala do paciente, não do dono; frase, não nome |
| **Oi Vaga** | Curto, cumprimento de WhatsApp | "oi vaga" | **Oi** é marca de telecom (Oi S.A.), classe 38. Evitar sem parecer |
| **Recepviva** | Da primeira rodada, continua livre | "recepviva" | Parecido com Vivo |

**Recomendação: Marcadinha.** É a única que é uma palavra só, fala a linguagem do cliente final do pequeno negócio e cabe num ícone ("M"). Plano B: Ficou Marcado, como slogan ou nome.

Checar antes de decidir: INPI (https://busca.inpi.gov.br/pePI/) nas classes 9, 35, 38 e 42; Registro.br; Instagram e TikTok com o nome. Busca pública não é parecer; quem confirma é advogado de marcas, e nada está reservado até o registro.

#### Tá Marcado: descartado

`tamarcado.com.br` é de outra empresa desde 2020 e mostra no ar a "TáMarcado!", uma plataforma de agendamento online, que é o nosso segmento. `tamarcado.com` está à venda na Afternic. O risco de colisão é alto.

### Terceira rodada (25/11/2026)

Consultei mais 80 nomes. Com .com.br e .com sem registro, e sem produto de mesmo nome na busca web:

| Nome | Promessa | Observação |
| --- | --- | --- |
| **Agenda Cheinha** | o resultado que o dono quer | fala de ganho, não de ferramenta |
| **Confirmadinho** | o horário confirmado, sem falta | combina com o lembrete |
| **Marcadinha** | "tá marcadinha" | uma palavra |
| **Ninguém Falta** | ataca a falta | frase longa |
| **Atentinha** | a recepcionista atenta | persona |
| **Cliente Chega** | o cliente aparece | descritivo |
| **Marcadeira** | quem marca por você | soa a profissão |
| **Quem Marca** | "quem marca é ela" | ambíguo sozinho |
| **Recepçãozinha / Balcãozinho** | a recepção pequena | o "ç" e o "ã" atrapalham no domínio |

Livres apenas no .com.br: Prontinha, Recepcionando.

### Decisão (25/11/2026)

O dono manteve **Consultório Aberto**: as rodadas acima soaram leves demais. `consultorioaberto.com.br` e `.com` estavam sem registro nesta data, e a busca web não achou produto com esse nome (o mais próximo é Consultorio.me). Limite conhecido: o nome fala de saúde. Se o produto for para salão ou barbearia, revisitar o nome ou criar uma linha com outro nome.

#### Família "Sempre Aberto" (25/11/2026)

- **Sempre Aberto**: `sempreaberto.com.br` foi registrado em 30/08/2026 por pessoa física, com DNS na AWS e site fora do ar; pode ser projeto em andamento. Livres: `sempreaberto.com`, `.app.br`, `.ia.br`, `.net.br`, `sempreabertoapp.com.br`. A busca web não achou produto com esse nome; o mais próximo é o Atendente24h.
- Com .com.br e .com livres: Agenda Sempre Aberta, Consultório Sempre Aberto, Recepção Sempre Aberta, Porta Sempre Aberta, Aberto o Dia Todo (`abertotododia`), Aberto 24h (`abertoate24h`), Sempre Atendendo, Não Fecha Nunca.
- **Tamo Aberto**: descartado. `tamoaberto.com.br` está no ar desde 10/2026 como "Tamo Aberto: sua loja de delivery sem comissão", um SaaS para pequeno negócio vendido pelo WhatsApp e por link. É público vizinho e o nome é igual. Variações livres (.com.br e .com): Tamos Aberto, Estamos Abertos.
- **Marca AI / Marca Aí**: descartado. Já existem dois produtos com esse nome: "MarcaAí — Agende sua quadra" (`usemarcaai.com`, agendamento de quadras esportivas) e "Marca Aí — desafios e check-ins" (`marcaaiapp.com`). `marcaai.com.br` (desde 2013), `.com`, `.ia.br` e `.app.br` têm dono, e `marca.ai` está à venda na Spaceship. "Marca" também quer dizer brand, o que confunde a busca.

### Nota (25/11/2026): direção visual mudou

O dono manteve o nome **Consultório Aberto**. A direção visual do painel mudou para **grafite monocromático com jade** como única cor de assinatura (jade = "o assistente está aqui"), substituindo o azul-petróleo de 24/11. Fonte de verdade: `DESIGN.md`. Cores, tipografia e primeiras telas descritas acima neste arquivo que conflitem com `DESIGN.md` ficam valendo só como histórico; a landing nova segue `DESIGN.md` e `landing-brief.md`.

### Voz da landing (30/11/2026): premium e curta

O dono achou a página verbosa e pouco premium. Regras para todo texto público:

- **Frases de até 8 palavras no título; até 15 no apoio.** Uma ideia por linha.
- **Afirma, não explica.** "Responde às 21h." e não "A mensagem chega enquanto você está com um paciente...".
- **Recurso, não fase.** "Aprove antes de enviar. Ou deixe automático." e não "Nos primeiros dias...".
- **Fácil, não "sem aprender".** Todo sistema se aprende; dizemos que o nosso é fácil e que configuramos para você.
- **Verbos no presente, segunda pessoa, sem exclamação, sem gíria.** "Assistente", nunca "robô" ou "bot".
- **Números só os que existem:** preços, franquias, lembretes 1 dia e 2 horas. Nada de "X% menos faltas".
- **"Em breve" sempre visível** no que não foi entregue.

Antes: "A mensagem chega enquanto você está com um paciente. Quando você vê, ele já marcou com outro."
Depois: "Você atende. Ele responde."

Deck completo em `landing-copy.md`.

## Operations

Base: `offer.md`, `numbers.json`, `docs/spec/07`, `docs/research/09`, `piloto.md`. Um fundador sozinho opera tudo no começo. Regras e preços de fornecedores mudam: confirmar cada um antes de contratar. Não é parecer jurídico nem contábil.

### 1. O ciclo de cada dia (marcado com * o que o cliente vê)

1. Manhã: painel do operador: erros da noite, conversas que passaram para humano, custo de IA do dia contra a planilha (alerta se desvio > 30%, spec 07).
2. * Convites do dia: enviar link, acompanhar quem parou no onboarding (e-mail em 1 e 3 dias, RF-84).
3. * Configuração assistida: ouvir o áudio do novo cliente, preencher serviços, preços, horários e perguntas; mandar para aprovação (meta: 1 dia útil).
4. * Suporte pelo WhatsApp do fundador (clientes nos primeiros 30 dias primeiro).
5. Revisão de qualidade: amostra de conversas com nota ruim no juiz; ajustar base do cliente com aprovação dele.
6. * Cobrança: faturas vencidas (escada de aviso em 0, 3 e 7 dias, spec 05).
7. Fim do dia: backups verificados (alerta automático), filas do pg-boss vazias.

### 2. Fornecedores (custo por uso ou fixo)

| Insumo | Fornecedor | Preço | Onde confirmar |
|---|---|---|---|
| Modelos de IA | Vercel AI Gateway (uma chave) | por uso; estimado em `docs/spec/07` | página de preços da Vercel |
| Juiz de saúde e urgência | TypeSafe (Jev), chave própria | por uso; não cotado | documentação TypeSafe |
| WhatsApp | Meta Cloud API (coexistência); cliente paga no próprio cartão | 1.000 respostas de atendimento/mês grátis por número; utility ~R$ 0,035 (pesquisa 01) | developers.facebook.com, tabela de preços por país |
| QR code (alternativa) | WAHA (motor GOWS) em contêiner próprio | licença Plus não cotada | waha.devlike.pro |
| Banco | Postgres em servidor próprio + backup contínuo no R2 | servidor sem cotação (R$ 300 estimado); R2 por GB | provedor escolhido; cloudflare.com/r2 |
| Cobrança da assinatura | Asaas | R$ 1,99 por cobrança (spec 07, não verificado) | asaas.com/precos |
| Agenda | Google Calendar API | sem custo no volume previsto (não verificado) | console do Google Cloud |

Nenhum preço real diferente de `numbers.json` foi encontrado nesta rodada; o CFO não precisa ser refeito. Cotações pendentes: servidor, contador, advogado, licença WAHA.

### 3. Pessoas

| Fase | Quem | Horas por semana | Custo |
|---|---|---|---|
| Piloto e meses 1-3 (até ~5 clientes) | Fundador: produto, configuração, suporte, vendas | tudo | sem salário (fora do CFO) |
| Meses 4-12 (até 30 clientes) | Fundador + suporte 20 h/semana quando passar de 20 clientes | +20 h | não orçado; com 20 clientes a contribuição é ~R$ 4.550/mês, o que pagaria meio período (encargos variam: contador) |

Capacidade de entrada: até **3 configurações assistidas por semana** (suposição: 1 a 2 h cada mais acompanhamento). Esse é o limite real de crescimento no ano 1.

### 4. Rotinas

**A. Configuração assistida (por cliente)**
1. Cliente conecta o WhatsApp no onboarding (o teste começa a contar).
2. Pedir um áudio de até 5 minutos: serviços, duração, preços, pacotes, horários, endereço, como quer ser apresentado.
3. Preencher passos 3 e 4 do onboarding; pacotes viram resposta de conhecimento.
4. Rodar o simulador com as 3 perguntas padrão e mandar o resultado ao cliente.
5. Cliente aprova; ativar em "aprovar antes de enviar"; instalar o PWA e as notificações junto com ele.
6. Marcar retorno em 3 e 7 dias.

**B. Reclamação de paciente ou erro do assistente**
1. Assumir a conversa (o assistente pausa).
2. Avisar o cliente pelo WhatsApp em até 1 hora útil.
3. Achar a causa: dado do cadastro, base ou modelo. Corrigir com aprovação do cliente.
4. Registrar no histórico de incidentes, sem conteúdo de mensagem.

**C. Cancelamento**
1. Confirmar o cancelamento sem tentar reter com desconto.
2. Acesso segue até o fim do período pago.
3. Perguntar o motivo em uma linha; registrar.
4. Exportação e exclusão conforme a política de privacidade.

**D. Revisão semanal (segunda-feira)**
1. Custo real x planilha. 2. Testes ativos e dia de vencimento. 3. Objeções da semana. 4. Três números do marketing.

### 5. Ferramentas

Já decididas no projeto: Asaas (assinatura), Google Agenda, painel próprio (PWA), pg-boss, Sentry/PostHog se configurados. Contabilidade: contador com emissão de nota de serviço; escolher na contratação.

### 6. Licenças, registros e seguros (confirmar cada um)

- CNPJ e enquadramento (Simples Nacional, CNAE de software/SaaS): gov.br/empresas-e-negocios; contador.
- Emissão de nota fiscal de serviço (NFS-e) no município da sede: prefeitura.
- Marca "Consultório Aberto" no INPI: busca de anterioridade antes de investir em marca (gov.br/inpi).
- LGPD: encarregado nomeado, política de privacidade e contrato de operador (rascunhos em `docs/legal`, revisão de advogado pendente).
- Meta: verificação da empresa, aceitação da política comercial do WhatsApp (uso restrito ao atendimento do próprio negócio do cliente).
- Seguro de responsabilidade civil profissional/cyber: avaliar com corretor; não obrigatório (não verificado).

### 7. Riscos

| Risco | Chance | Impacto | Plano |
|---|---|---|---|
| Assistente informa algo errado a paciente | média | alto | aprovar antes de enviar no início; preço e horário só por ferramenta; rotina B |
| Meta bloqueia ou muda regra para IA no WhatsApp | baixa | alto | uso restrito ao atendimento; adaptador QR como contingência; nível "desligado" |
| Fundador doente ou indisponível | média | alto | nível "desligado" mantém lembretes; mensagem de ausência; documentar rotinas |
| Ninguém paga depois do teste | média | alto | gatilho do marketing (5 testes sem pagante = mudar oferta ou segmento) |
| Provedor de IA cai | média | médio | gateway com mais de um modelo; nível "desligado" como contingência |
| Custo de IA acima da planilha | baixa | médio | alerta de 30%; teto por conversa (spec 01) |
| Vazamento de dado | baixa | alto | RLS e teste de isolamento; logs sem conteúdo; plano de incidente da LGPD |
| Backup falha | baixa | alto | teste de restauração trimestral |
| Inadimplência | média | baixo | escada 0/3/7 dias e modo restrito |
| Concorrente lança plano solo barato | média | médio | configuração assistida e "aprovar antes" como diferença; preço aberto |

## Launch plan

Base: `marketing.md`, `ops.md`, `pricing.md`, `numbers.json`, `piloto.md`. O dono não deu data de abertura; datas abaixo partem de hoje (25/11/2026) com o caminho mais curto realista. Suposição registrada: abertura dos convites em **19/01/2027**, depois de 6 semanas de piloto.

### 1. O teste antes de gastar

Negócio de assinatura: **pré-venda de fundador**. Os 10 primeiros convites, com o teste de 14 dias e a condição de fundador (mensalidade travada por 12 meses). Metade vê o Agenda a R$ 297, metade a R$ 247.

**Linha de sucesso (escrita antes):** de 10 convidados que fazem a demonstração, pelo menos 6 conectam o WhatsApp e pelo menos 3 pagam no dia 15. Painel simulado: 0 de 18 compraram com o pitch v1. Se os reais ficarem abaixo da linha, acreditar nos reais e voltar para `offer.md` ou `pricing.md`. Se passarem, o painel subestimou e a oferta v2 está validada.

Gasto grande que espera o teste: revisão jurídica (R$ 3.000) só depois de 3 pagantes ou antes do primeiro paciente real, o que vier primeiro; nenhuma verba de anúncio.

### 2. Contagem regressiva

| Semana | Tarefa | Dono | Prazo |
|---|---|---|---|
| 25/11 a 06/12 | Piloto: transcrever respostas pendentes (perguntas 10 e 12), intervalos da agenda, regra de desmarcação da manhã | fundador | 06/12 |
| 25/11 a 06/12 | **Crítico:** templates utility de lembrete aprovados na Meta; notificação real de urgência (E-16) | fundador | 06/12 |
| 07/12 a 13/12 | Piloto ligado em "aprovar antes de enviar" com o quiropraxista | fundador | 08/12 |
| 07/12 a 20/12 | Site: remover implantação de /precos e FAQ (este PR); landing nova a partir de `landing-brief.md` | fundador | 20/12 |
| 07/12 a 20/12 | **Crítico:** revisão jurídica de termos e privacidade antes de paciente real fora do piloto | advogado | 20/12 |
| 14/12 a 10/01 | 10 conversas de campo com indicados do piloto; anotar objeções | fundador | 10/01 |
| 05/01 a 16/01 | Depoimento e números do piloto por escrito (só se o piloto autorizar) | fundador + piloto | 16/01 |
| 05/01 a 16/01 | CNPJ, NFS-e e Asaas em produção | fundador + contador | 16/01 |
| 12/01 a 18/01 | Ensaio: um convite para um conhecido fazer o onboarding inteiro; medir tempo (alvo ~9 min) | fundador | 18/01 |
| 19/01 | Abertura dos convites (até 3 por semana) | fundador | 19/01 |

**Caminho crítico:** templates da Meta e notificação de urgência → piloto ligado → revisão jurídica → abertura. Se qualquer um atrasar, a abertura atrasa.

### 3. Dia da abertura (19/01/2027)

| Hora | O que |
|---|---|
| 08:00 | Painel do operador: tudo verde (banco, filas, backups, Meta) |
| 09:00 | Enviar os 3 primeiros convites (indicados do piloto) |
| 10:00 | Post no Instagram: vídeo da conversa de exemplo (dados fictícios) |
| 10:00-18:00 | Acompanhar cada onboarding ao vivo; configuração por áudio no mesmo dia |
| 18:00 | Revisar: quem conectou o WhatsApp, onde travou, tempo de onboarding |
| Se algo quebrar | Meta fora: adiar conexão e avisar; IA fora: nível "desligado"; erro de cobrança: teste continua, cobrança manual depois |

### 4. Primeiros 30 dias

Números por semana: testes com WhatsApp conectado; pagantes (equilíbrio: 6, CFO); demonstrações; custo real de IA x planilha.

| Dia | Perguntas |
|---|---|
| 7 | Quanto tempo levou o onboarding de verdade? Alguém travou no WhatsApp? Quantas respostas o dono editou? |
| 14 | Quantos testes viraram pagantes no dia 15? Qual objeção se repetiu? R$ 247 ou R$ 297 converteu melhor? |
| 30 | Ritmo está perto de 1-2 pagantes/mês (CFO, meses 1-2)? Algum incidente com paciente? Mudar oferta, preço ou segmento? |

### Revisão (30/11/2026)

- **Pré-venda muda:** sem teste de 14 dias. Os 10 primeiros convites pagam implantação (R$ 497) e mensalidade desde o primeiro mês. Linha de sucesso nova, escrita antes: de 10 demonstrações com os dados do profissional, **pelo menos 3 pagam a implantação** e 2 continuam no mês 2.
- **Teste real:** metade com garantia da implantação, metade sem (se o dono aprovar a garantia). Substitui o teste R$ 247 x R$ 297.
- **Antes da abertura:** site com o deck de `landing-copy.md` (vitrine completa, "em breve" marcado, quatro planos, implantação, link "Entrar"); termos de uso atualizados para implantação e ausência de teste (revisão jurídica no caminho crítico).
- **Dias 14 e 30:** trocar "testes que viraram pagantes" por "demonstrações que viraram implantação paga" e "pedidos de reembolso da garantia".

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
