# 09 — Site, aquisição, cadastro sozinho e suporte

Objetivo: vender sem chamada de vendas e atender sem equipe grande. O profissional descobre pelo Google ou por indicação, testa pelo WhatsApp, cadastra, configura e ativa sozinho.

## O que limita a escala

Não é o site. São duas aprovações de terceiros, que precisam estar prontas antes de qualquer divulgação em volume:

| Limite | Efeito sem a aprovação |
|---|---|
| Meta, Tech Provider verificado | Só 10 clientes novos por semana. Verificado: 200 |
| Google, verificação OAuth | Tela de "app não verificado" no cadastro e teto de usuários em modo de teste |

Enquanto não saem, o site funciona com lista de espera e convites em lotes. **Decisão do dono (25/11/2026): a conta só é criada por convite** (H-37): todo "Começar" ou "Teste grátis" do site leva à lista de espera.

## Site

### Arquitetura

- Aplicação separada no monorepo: `apps/site`, em Astro, gerada como páginas estáticas e publicada no Cloudflare Pages. Motivo: o painel é uma aplicação React de página única, ruim para busca; conteúdo precisa de HTML pronto e carregamento rápido.
- Conteúdo em Markdown versionado no repositório (páginas, artigos, central de ajuda). Sem CMS no início.
- Mesma identidade do painel: tokens e tipografia do `DESIGN.md`. Direção e revisão com a skill `impeccable`.
- Domínio do site separado do painel (`app.`), para isolar cookies e sessão.

### Página inicial

| Bloco | Conteúdo |
|---|---|
| Abertura | Posicionamento genérico para qualquer negócio com hora marcada, em "cliente": "Sua recepção no WhatsApp" (responde, marca, lembra, preenche vaga, traz o paciente de volta; a conta mensal "em breve"). O problema em uma frase e a ação principal: "Converse com a demonstração no WhatsApp" |
| Demonstração | `/demonstracao` (H-167): quatro conversas de exemplo inventadas de um negócio fictício ("Studio Exemplo"), com o aviso de que são ilustrativas. As conversas reais de teste do laboratório (urgência, remédio) ficam na página do segmento de saúde, que a demonstração linka |
| Como funciona | Três passos: conectar o WhatsApp, cadastrar serviços e horários, ativar |
| Casos difíceis | "Tente fazer ela errar": seis trocas fictícias genéricas (desconto, "pode ser quinta" com dois horários, marcar para outra pessoa, horário ocupado no Google Agenda, pedido de falar com uma pessoa, mensagem fora do expediente), cada uma com uma linha do que prova. Toda resposta é algo que o produto faz pelas regras do agente (H-162, H-165) |
| Jornada do paciente | Antes de marcar, marcação, lembrete com botão, vaga preenchida pela lista de espera, avaliação e retorno, aprovar ou assumir, e a conta mensal ("em breve"). O plano de cada etapa vem de `FEATURE_PLAN` |
| Agenda x recepção | App de agenda espera o paciente marcar sozinho; a recepção conversa até marcar e mostra a conta ("em breve"). Sem nome nem preço de concorrente |
| Como garantimos | Preço, horário e marcação vêm do cadastro e da agenda por ferramentas; toda resposta é conferida antes de sair; nenhuma versão sai sem passar na bateria de casos críticos (H-140, H-141, `FIDELITY.md`). Sem percentuais nem nomes de modelo |
| Controle | "Você responde pelo celular e o assistente se cala"; aprovar antes de enviar |
| Começar sem medo | Configuração pelo seu áudio, mesmo número, aprovar antes de enviar, assumir com um toque, garantia de implantação (dias úteis de `SETUP_GUARANTEE_BUSINESS_DAYS`), sem fidelidade |
| Segmentos | Um cartão por página de segmento (`lib/niches`), começando por quiropraxia e acupuntura. Conteúdo específico de saúde (serviço real do piloto, SAMU 192, remédio, agulha, limites clínicos) fica só nessas páginas (H-165) |
| Segurança | `/seguranca` (H-167): genérica, em "cliente" e "negócio": onde ficam os dados, proteção, sem treino de IA, o que é apagado e quando, como a IA é controlada. Os limites de saúde (sem orientação clínica, queixa só na mensagem, resumo de exame H-53, anamnese H-81, SAMU 192) ficam num bloco "Para negócios de saúde" que linka a página do segmento |
| Calculadora | Receita perdida por mensagens sem resposta e por faltas |
| Quiropraxia e acupuntura (H-158) | `/quiropraxia-e-acupuntura`: para quem atende sozinho; serviço real do piloto, três conversas de exemplo (ilustrativas, sem orientação clínica), calculadora com R$ 250 e as sessões que pagam cada plano |
| Preços | Tabela pública, franquia, custo estimado da Meta. Genérica, em "cliente" (H-167); os nomes dos planos (Consultório, Clínica) são os de `plans.ts` |
| Perguntas frequentes | As dez dúvidas de compra |
| Chamada final | Pedir convite (7 dias grátis desde 26/12/2026, H-266) |

| ID | Requisito |
|---|---|
| RF-70 | Nenhum depoimento, número de clientes ou resultado inventado. Só entram dados reais, começando pelo piloto com autorização escrita |
| RF-71 | Nenhuma promessa de resultado clínico nem de aumento garantido de faturamento |
| RF-72 | Preço e franquia do site lidos da mesma fonte que o painel usa, para nunca divergirem |
| RF-73 | Ação principal em toda página: demonstração no WhatsApp ou pedir convite (7 dias grátis desde 26/12/2026, H-266) |
| RF-74 | Formulários com Turnstile; lista de espera com confirmação por e-mail |
| RF-74a | Lista de espera (S-01): `POST /api/waitlist` na API, com o site em outra origem (CORS só para `SITE_ORIGIN`). Turnstile verificado no servidor, limite de 10 envios por minuto por endereço (em memória, por processo) e e-mail guardado em minúsculas: repetir o e-mail não duplica nem reenvia a confirmação. Enquanto a demonstração (S-03) e o cadastro (S-05) não existem, a ação principal do site é a lista de espera |

### Busca (SEO)

Técnico:

- HTML estático, sitemap, `robots.txt`, URLs canônicas, títulos e descrições únicos, imagens de compartilhamento geradas por página.
- Dados estruturados: `Organization`, `SoftwareApplication` com preço, `FAQPage`, `Article`, `BreadcrumbList`.
- Metas: LCP abaixo de 2 segundos em 4G, CLS abaixo de 0,1, nota de acessibilidade 95 ou mais no Lighthouse. Medido no CI.
- `llms.txt` e respostas diretas no topo das páginas, para aparecer em assistentes de IA.
- Search Console e análise de uso desde o primeiro dia; banner de consentimento de cookies.

Conteúdo, em ordem de prioridade:

| Tipo | Exemplo | Observação |
|---|---|---|
| Página por especialidade | "Secretária virtual para psicólogos" | Uma por especialidade liberada, com as regras do conselho e exemplos reais daquela área. Não publicar especialidade sem política revisada |
| Página por problema | "Como reduzir faltas em consultas", "Agendamento pelo WhatsApp" | Intenção de compra alta |
| Ferramentas gratuitas | Calculadora de faltas, gerador de mensagem de confirmação, estimador de custo da Meta | Atraem links e cadastros |
| Comparações | "Alternativa a [concorrente]" | Só com fatos verificados e data; sem depreciar |
| Guias | "WhatsApp Business API para consultórios: quanto custa", "LGPD no atendimento por WhatsApp" | Autoridade; revisados quando a Meta mudar preço |
| Modelos | Mensagens de lembrete, política de cancelamento | Úteis mesmo para quem não compra |

Não fazer: páginas por cidade geradas em massa nem texto genérico produzido por IA em volume. O Google trata como conteúdo de baixa qualidade e derruba o domínio inteiro. Cada página precisa de informação própria.

## Cadastro e ativação sem ajuda

**Entrada só por convite (decisão do dono, 25/11/2026; H-37).** O operador cria em `/operador` um convite com o nome do consultório (e-mail opcional, só para preencher o cadastro). O link `/convite/:token` vale uma vez, por 7 dias; o banco guarda só o hash do token. O link leva direto à criação da conta (Google ou e-mail), que já abre o consultório com o nome do convite e cai na configuração guiada. Sem convite válido, a API recusa o cadastro (e-mail e Google) com mensagem que aponta para a lista de espera; quem já tem conta continua entrando normalmente. Quem foi convidado para a equipe de um consultório (convite de membro) também pode criar o próprio acesso.

Fluxo guiado, um passo por vez, nesta ordem (decisão do dono, 25/11/2026; conteúdo dos passos pela pesquisa `docs/research/09-onboarding-e-features.md`, H-39), com o progresso salvo a cada passo, pensado para o celular e para menos de 10 minutos:

1. **Onde seus clientes acham você:** um campo para o link do site ou do Google Maps, ou o texto colado da bio do Instagram. O servidor lê a página e uma chamada de IA sugere nome, endereço, telefone, horário, serviços, pacotes e descrição (H-40). Tela única "Encontramos isto, confere?" com tudo editável; nada é salvo antes do toque em "Salvar o que conferi". Depois, a área (fichas) e o CPF ou CNPJ. "Ver uma conversa de exemplo" abre o simulador já neste passo.
2. **Conectar WhatsApp** (Embedded Signup, coexistência) e forma de pagamento na Meta, mais o campo opcional "cole sua mensagem de boas-vindas atual" (a Meta não importa saudação nem ausência do app Business). Pode ser pulado para seguir, mas a ativação exige o WhatsApp conectado.
3. **Serviços e preços:** exemplos da área a pedido, o que a revisão salvou, pacotes com valor exato.
4. **Horários:** a grade da semana (a da revisão ou uma sugestão segunda a sexta, 9h às 18h, para confirmar) e a seção Google Agenda. Só avança com pelo menos uma faixa.
5. **Teste com seus dados:** simulador com três perguntas sugeridas ("Quanto custa?", "Tem horário amanhã?", "Onde fica?") e, em cada resposta, "Boa" ou "Ajustar", que abre o lugar de onde a resposta veio (serviços, horários, endereço ou respostas).
6. **Ativar** em "aprovar antes de enviar", com instalar o painel na tela inicial e permitir notificações.

Depois da ativação, o Início mostra uma lista curta: tom de voz, lembretes (já ligados), link de avaliação do Google, pacotes e perguntas sem resposta, convidar a secretária (em breve).

| ID | Requisito |
|---|---|
| RF-80 | **Teste grátis de 7 dias a partir de ligar o assistente, sem cartão (H-266, decisão do dono, 26/12/2026).** Antes: ~~Teste grátis de 14 dias~~ Substituído pela decisão do dono (30/11/2026): sem teste grátis; taxa de implantação de R$ 497,00, uma vez só, em 2 parcelas sem juros cobradas ao escolher o plano; o primeiro mês é cobrado ao ligar o assistente, que atende quando esse pagamento é confirmado (H-54, decisão do dono de 03/12/2026). Texto antigo: teste grátis de 14 dias, sem cartão, contados a partir da conexão do WhatsApp (H-24); antes disso o consultório fica em configuração, sem prazo. O custo de IA de um teste é da ordem de poucos reais; a franquia gratuita da Meta cobre as mensagens |
| RF-81 | Um CPF ou CNPJ por conta (continua valendo sem o teste). Texto antigo: limites contra abuso no teste: Turnstile, verificação de e-mail, um teste por CPF ou CNPJ e por número, teto de conversas |
| RF-82 | ~~O simulador vem antes de conectar o WhatsApp~~ Substituído pela decisão do dono (25/11/2026): o WhatsApp vem logo depois do CPF/CNPJ, porque o teste só começa com ele conectado; o simulador continua antes da ativação |
| RF-83 | Cada passo tem ajuda no próprio lugar (texto curto e vídeo de até 60 segundos) e botão "preciso de ajuda" |
| RF-84 | Passo abandonado gera lembrete por e-mail em 1 dia e em 3 dias, e oferta de configuração assistida em 15 minutos |
| RF-85 | Erros da Meta e do Google traduzidos para linguagem comum, com o que fazer |
| RF-86 | Funil medido passo a passo; meta inicial: metade dos que chegam ao simulador ativam |
| RF-87 | Assinatura, troca de plano, notas e cancelamento feitos pelo próprio cliente. Cancelar leva o mesmo número de toques que assinar |
| RF-88 | Só para testes começados antes de 30/11/2026 (H-53): ao fim do teste sem assinatura: assistente passa a "desligado", dados preservados por 30 dias |

## Central de ajuda

- Dentro do site, em Markdown, com busca. Pública, o que também traz tráfego.
- Organização por tarefa: começar, WhatsApp, agenda, pagamentos, assistente, conta e cobrança, privacidade.
- Cada artigo responde a uma pergunta, com passos e capturas de tela.
- A mesma base alimenta o assistente de suporte.
- Páginas legais, renderizadas de `docs/legal/` (fonte única; a coleção `legal` do Astro lê os arquivos): `/termos`, `/privacidade` (URL estável, usada no cadastro do app da Meta), `/contrato-de-operador`, `/suboperadores`, `/aviso-ao-paciente` e `/termo-conexao-qr`. Links no rodapé de todas as páginas. Política de cookies: o site não usa cookies de rastreio; sai quando passar a usar.
- Página de status pública com histórico de incidentes.

## Suporte

| Camada | Como | Cobre |
|---|---|---|
| 1. Ajuda no lugar | Textos e vídeos em cada tela | Dúvida de uso |
| 2. Assistente de suporte | Nosso próprio produto, num número de WhatsApp nosso, com a central de ajuda como base | Perguntas repetidas, 24 horas |
| 3. Pessoa | Transferência do assistente para nós, pelo mesmo inbox | O que o assistente não resolve |
| 4. Configuração assistida | Chamada de 15 minutos, agendada pelo próprio assistente | Quem travou no onboarding |

| ID | Requisito |
|---|---|
| RF-90 | Atender o suporte com o próprio produto. É vitrine e teste diário |
| RF-91 | Do painel, o cliente abre o suporte com contexto: conta, plano, estado das integrações, último erro |
| RF-92 | Alertas que evitam chamado: canal desconectado, Google expirado, pagamento da Meta ausente, franquia a 80% |
| RF-93 | Toda dúvida resolvida por pessoa vira artigo ou correção de produto na mesma semana |
| RF-94 | Prazo de primeira resposta humana por plano, publicado na página de preços |
| RF-95 | Acesso do suporte à conta do cliente segue RN-35: motivo, tempo limitado, auditoria |

## Aquisição além da busca

| Canal | Como |
|---|---|
| Indicação | Desconto de 20% a 50% numa mensalidade (pelo plano do indicado) para quem indica e na 1ª mensalidade de quem entra, nunca na taxa de implantação (H-74); link próprio no painel; o formulário de convite explica o desconto a quem chega pelo link |
| "Atendido por" | Assinatura opcional e discreta no perfil do WhatsApp Business do cliente, com desconto para quem mantém |
| Demonstração | Número público de consultório fictício; QR code em material e eventos |
| Conteúdo curto | Vídeos de conversas reais anonimizadas e de configuração em minutos |
| Parcerias | Cursos e associações de cada especialidade; contadores de profissionais de saúde |
| Agências | Revenda com marca própria (fase 5) |
| Anúncio com clique para o WhatsApp | Cai direto na demonstração; a janela gratuita da Meta reduz o custo da conversa |

### Diagnóstico gratuito pela conversa (VEN-01, H-159)

Página pública `/diagnostico`, ligada no rodapé e no mapa do site. O profissional escolhe um ou mais `.txt` (ou `.zip` com o `.txt`) de "Exportar conversa" do WhatsApp (Android ou iPhone) e informa qual dos nomes detectados é ele, os dias e horas de atendimento (padrão seg a sex, 8h às 18h) e, se quiser, o valor da sessão.

- O arquivo é lido só no navegador: nenhuma requisição, nada guardado, nenhum evento com conteúdo, nenhum modelo de IA. Um teste prova que o processamento não usa `fetch`, XHR, WebSocket nem `sendBeacon`.
- A saída são contagens: período coberto, mensagens de clientes fora do horário, mediana da primeira resposta por sequência de mensagens do cliente, pedidos de horário (palavras-chave simples) sem resposta por mais de 2 h e dias mais movimentados. Nenhum texto de mensagem aparece.
- A conta: valor da sessão (mascarado em reais, começa vazio) × pedidos sem resposta por mês × suposição de conversão (padrão "1 em 3", editável, mostrada como "suposição"), com o preço dos planos de `packages/core/src/plans.ts` ao lado ("1 sessão paga o Essencial"). Tudo rotulado como estimativa, sem promessa de resultado.
- Termina com o convite ("Pedir convite").

## E-mail

Transacional por um provedor de envio (Resend ou equivalente): verificação, lembretes de onboarding, avisos de franquia e cobrança, resumo semanal. Nunca conteúdo de conversa de paciente por e-mail.

## Medição

Indicadores do funil: visitas, conversas com a demonstração, cadastros, chegada ao simulador, ativação, conversão do teste em assinatura, cancelamento por mês, custo de aquisição por canal, chamados por cliente ativo.


### Páginas de segmento

Cada segmento é um arquivo de dados em `apps/site/src/lib/niches/` (tipo `Niche`) mais uma página de uma linha que usa `components/niche/NichePage.astro`: abertura, serviço real (só com autorização por escrito do dono), casos difíceis do segmento, o que o assistente não faz, conversas de exemplo, a conta das sessões e a calculadora. A página longa de SEO do mesmo segmento (`lib/seo-pages`) aponta para a página de segmento e vice-versa, sem repetir o texto. O primeiro segmento é `/quiropraxia-e-acupuntura`. O site não menciona Pix do paciente nem sinal (removidos em 09/12/2026).
