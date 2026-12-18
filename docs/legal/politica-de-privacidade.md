# Política de Privacidade — Consultório Aberto

**Versão 1.3 — vigente a partir de 01/12/2026**

## 1. A quem se aplica

1.1. Esta política explica como Mauricio de Oliveira Kwitko, CNPJ 40.585.767/0001-44, Rua Castro Alves, 1015, Independência, Porto Alegre (RS), CEP 90430-131 ("nós"), trata os dados pessoais de:

a) **clientes e usuários do painel**: profissionais e pequenos negócios que contratam o Consultório Aberto e as pessoas da equipe que eles cadastram;

b) **visitantes do site** e quem entra na lista de espera.

1.2. Para esses dados, **somos o controlador** (LGPD, art. 5º, VI).

1.3. **Esta política não trata dos dados dos pacientes** dos nossos clientes. Para esses, o controlador é o profissional ou negócio que atende o paciente, e nós somos operadores. O paciente deve consultar o aviso de privacidade do profissional. Quando o cliente liga a leitura de imagens, tratamos como operadores, por instrução dele, as fotos que o paciente envia (documento ou carteirinha e pedido médico ou exame): a imagem vai a um provedor de inteligência artificial só para essa leitura, sem treino e sem retenção pelo provedor, e o resultado fica visível só no painel do cliente, apagado com a foto em até 90 dias. Nossas obrigações sobre esses dados estão no [Contrato de Operador](contrato-de-operador.md).

## 2. Encarregado

2.1. Encarregado pelo tratamento de dados pessoais: Mauricio de Oliveira Kwitko, privacidade@consultorioaberto.com.br.

## 3. Dados que tratamos

| Origem | Dados |
| --- | --- |
| Cadastro e conta | Nome, e-mail, senha (guardada só como hash), telefone, nome do negócio, CPF ou CNPJ, especialidade, endereço do atendimento |
| Login com Google | Nome, e-mail e identificador da conta Google |
| Cobrança | Plano, faturas, situação de pagamento, dados necessários à nota fiscal. Dados de cartão são tratados pela Asaas e não chegam até nós |
| Uso do painel | Registros de acesso (IP, data e hora), ações de configuração, registros de auditoria, preferências de notificação |
| Integrações | Tokens de acesso à Meta, ao Google e à Asaas, guardados cifrados |
| Suporte | Mensagens trocadas com o suporte |
| Site e lista de espera | E-mail e dados informados no formulário; verificação anti-robô (Cloudflare Turnstile) |
| Notificações | Endereço de inscrição de notificação do navegador (Web Push), sem conteúdo de mensagem |

## 4. Para que usamos e com qual base legal

| Finalidade | Base legal (LGPD, art. 7º) |
| --- | --- |
| Criar e manter a conta, prestar o serviço, dar suporte | Execução de contrato (V) |
| Cobrar, emitir nota fiscal, cumprir obrigações fiscais | Execução de contrato (V) e obrigação legal (II) |
| Guardar registros de acesso | Obrigação legal (II; Marco Civil, art. 15) |
| Segurança, prevenção a fraude e abuso (um teste por CPF ou CNPJ, verificação anti-robô) | Legítimo interesse (IX) |
| Avisos operacionais (fim do teste, fatura, franquia, cadastro incompleto) | Execução de contrato (V) |
| Melhorar o serviço com métricas agregadas de uso | Legítimo interesse (IX) |
| Lista de espera e comunicação comercial | Consentimento (I), revogável a qualquer momento |
| Exercer direitos em processo | Exercício regular de direitos (VI) |

## 5. Com quem compartilhamos

5.1. Usamos prestadores de serviço que tratam dados em nosso nome, listados em [suboperadores.md](suboperadores.md). Para os dados desta política, os principais são: hospedagem e banco de dados (servidor no Brasil), Cloudflare (armazenamento e verificação anti-robô), Asaas (cobrança), Google (login), Sentry e Axiom (erros e registros técnicos, sem conteúdo de mensagem) e o provedor de e-mail transacional.

5.2. Compartilhamos dados com autoridades quando a lei ou ordem judicial exigir.

5.3. Não vendemos dados pessoais.

5.4. **Dados do Google Agenda.** Quando você conecta o Google Agenda, acessamos só o que o atendimento precisa: a lista das suas agendas (para você escolher uma), os horários ocupados da agenda escolhida e os eventos que o Consultório Aberto cria nela. Usamos esses dados apenas para mostrar horários livres e criar, mudar ou cancelar os atendimentos marcados pelo painel ou pelo assistente. O uso e a transferência, para qualquer outro aplicativo, de informações recebidas das APIs do Google seguem a [Política de Dados do Usuário dos Serviços de API do Google](https://developers.google.com/terms/api-services-user-data-policy), incluindo os requisitos de Uso Limitado. Não usamos dados do Google para publicidade, não os vendemos, não os usamos para treinar modelos de IA e nenhuma pessoa os lê, salvo com o seu consentimento, para segurança ou por exigência legal. Os títulos dos eventos do Google aparecem só para você, no painel, e nunca vão a modelo de IA. A única informação derivada do Google que um modelo de IA recebe é a lista de horários livres calculada a partir dos horários ocupados, para o assistente oferecer horários ao paciente; ela passa pelo Vercel AI Gateway (OpenAI e Anthropic) com retenção zero (zero data retention) e sem treino, e esses provedores não podem usá-la para treinar modelos. Você pode desconectar a qualquer momento no painel ou em https://myaccount.google.com/permissions; ao desconectar, apagamos os tokens de acesso.

## 6. Transferência internacional

6.1. Alguns prestadores ficam fora do Brasil (por exemplo, Estados Unidos e União Europeia). Nesses casos usamos os mecanismos do art. 33 da LGPD, preferindo as cláusulas-padrão contratuais aprovadas pela ANPD (Resolução CD/ANPD 19/2024, Anexo II). A lista de suboperadores indica o local de cada um.

## 7. Por quanto tempo guardamos

| Dado | Prazo |
| --- | --- |
| Dados da conta | Enquanto o contrato durar e por 30 dias após o fim, para exportação; depois eliminados |
| Registros de acesso | 6 meses (Marco Civil, art. 15) |
| Dados fiscais e de cobrança | Pelo prazo da legislação fiscal |
| Registros de auditoria | 12 meses, sem conteúdo de conversa |
| Lista de espera | Até o convite ou até o pedido de saída |

## 8. Segurança

8.1. Adotamos medidas técnicas e administrativas para proteger os dados, entre elas: isolamento dos dados de cada cliente no banco, tokens de terceiros cifrados com chave fora do banco, conexões cifradas, backups diários, registros técnicos sem conteúdo de mensagem e acesso da nossa equipe a dados de cliente só com motivo, por tempo limitado e com registro visível ao cliente.

8.2. Nenhum sistema é totalmente seguro. Se houver incidente que possa causar risco ou dano relevante, comunicaremos os titulares afetados e a ANPD, conforme o art. 48 da LGPD.

## 9. Cookies

9.1. O painel usa cookies essenciais de sessão e de autenticação, sem os quais não funciona.

9.2. O site não usa cookies de publicidade nem de análise na data desta versão; mede visitas com o Cloudflare Web Analytics, sem cookies e sem perfil individual (detalhes na [Política de Cookies](politica-de-cookies.md)). A verificação anti-robô (Cloudflare Turnstile) pode tratar dados técnicos do navegador. Se passarmos a usar cookies não essenciais, pediremos consentimento antes.

## 10. Seus direitos

10.1. Você pode pedir, pelo e-mail do encarregado: confirmação de tratamento, acesso, correção, anonimização, bloqueio ou eliminação de dados desnecessários, portabilidade, informação sobre compartilhamento, revogação de consentimento e revisão de decisão automatizada (LGPD, arts. 18 e 20).

10.2. **Como pedir a exclusão dos seus dados (inclusive os recebidos pelo aplicativo na Meta ou no Google):** escreva para privacidade@consultorioaberto.com.br com o assunto "Exclusão de dados", do e-mail da sua conta ou informando o telefone usado no WhatsApp. Apagamos os dados em até 15 dias, salvo os que a lei manda guardar, e confirmamos por e-mail.

10.3. Respondemos em até 15 dias. Podemos pedir confirmação de identidade.

10.4. Você também pode reclamar à ANPD (www.gov.br/anpd).

## 11. Mudanças

11.1. Avisaremos mudanças relevantes pelo painel ou por e-mail antes de valerem.
