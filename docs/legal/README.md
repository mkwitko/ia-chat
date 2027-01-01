# Documentos legais

Versão 1.0, vigente a partir de 25/11/2026 (Termos de Uso: versão 1.2, de 26/12/2026, com o teste grátis de 7 dias, decisão do dono; a 1.1, de 30/11/2026, trouxe a taxa de implantação; política de privacidade na 1.1, de 30/11/2026: leitura de imagens, decisão do dono de 26/11/2026; aviso ao paciente na 1.2, de 03/12/2026: anamnese, H-81, aprovado pelo dono em 03/12/2026; em 26/12/2026, a pedido do dono e sem revisão de advogado: aviso ao paciente 1.3 (1.4 em 01/01/2027: tipo do arquivo enviado, H-309), suboperadores 1.1, contrato de operador 1.1 (1.2 em 01/01/2027, H-309) e cookies 1.1, com os fornecedores reais, H-269). Aprovada pelo dono em 25/11/2026 sem revisão de advogado (decisão registrada em `docs/spec/README.md`). Estes arquivos são a **fonte única**: o site (`apps/site`) os lê daqui e publica `/termos`, `/privacidade`, `/contrato-de-operador`, `/suboperadores`, `/aviso-ao-paciente` e `/termo-conexao-qr`. Para mudar um texto, edite o arquivo aqui e suba a versão no topo dele.

Dados da empresa: Mauricio de Oliveira Kwitko, CNPJ 40.585.767/0001-44, também encarregado (DPO).

## Documentos

| Arquivo | Para quê | Quem aceita ou assina | Onde aparece |
| --- | --- | --- | --- |
| [termos-de-uso.md](termos-de-uso.md) | Contrato de uso do serviço (B2B): planos, cobrança, teste, cancelamento, uso aceitável, limites da IA, responsabilidade, foro | Cliente (dono da conta), no cadastro por convite | Site e painel |
| [politica-de-privacidade.md](politica-de-privacidade.md) | Como tratamos os dados dos nossos clientes (profissionais, equipe) e dos visitantes do site, como **controladores** | Informativo | Site e painel |
| [aviso-privacidade-paciente.md](aviso-privacidade-paciente.md) | Modelo de aviso que o **cliente** mostra ao paciente: versão curta para o WhatsApp e versão completa para link | O cliente adapta e publica; é dele (controlador) | Primeira mensagem (M-01) e link no perfil |
| [contrato-de-operador.md](contrato-de-operador.md) | Acordo de tratamento de dados (LGPD, controlador e operador) sobre os dados dos pacientes | Cliente, junto com os Termos | Anexo dos Termos |
| [transferencia-internacional.md](transferencia-internacional.md) | Documento **interno** do dono: checklist dos DPAs e aditivos a aceitar com cada fornecedor no exterior, status e texto das cláusulas-padrão da ANPD (Anexo II) | Dono, com cada fornecedor | Fora do produto; não é publicado |
| [suboperadores.md](suboperadores.md) | Lista pública e versionada de suboperadores, com finalidade, dados e local | Informativo | Site |
| [termo-conexao-qr.md](termo-conexao-qr.md) | Termo de ciência do risco da conexão não oficial por QR code (RF-27) | Cliente, no painel, antes de conectar | Onboarding |
| [termo-piloto.md](termo-piloto.md) | Consentimento do cliente piloto para depoimento e uso das métricas do piloto | Cliente piloto, por escrito | Fora do produto |

## Pendências operacionais

Em 26/12/2026: DPA da TypeSafe (Jev) a aceitar; aviso aos clientes sobre a lista de suboperadores 1.1 (contrato de operador, 7.3); revisão do advogado sobre a base legal das mensagens de retorno (H-269) e o texto das transferências (8.2).

Marcadores ainda abertos nos textos (preencher e remover daqui):

- `Rua Castro Alves, 1015, Independência, Porto Alegre (RS), CEP 90430-131`, `contato@consultorioaberto.com.br`, `privacidade@consultorioaberto.com.br`: Termos, Política, Contrato de Operador e termo do piloto.
- `Porto Alegre (RS)`: Termos de Uso, cláusula 18.2.
- Região da conta Oracle Cloud (servidor): `suboperadores.md` (hospedagem e e-mail já nomeados: Oracle Cloud e Resend).
- Valor do profissional adicional do plano Clínica: Termos, cláusula 5.1 (hoje remete à página de preços).
- Valores adotados por padrão, sem fonte na especificação, para ajustar se o dono quiser: reajuste anual pelo IPCA (7.3), multa de 2% e juros de 1% ao mês (8.5), suporte em dias úteis das 9h às 18h (13.4), backups eliminados em até 35 dias (contrato de operador 12.2), registros de auditoria por 12 meses (Política).
- Cláusulas-padrão da ANPD com cada suboperador fora do Brasil e conferência da região de cada conta (Cloudflare, Langfuse, Sentry, Axiom, Oracle): checklist por prioridade em [transferencia-internacional.md](transferencia-internacional.md) (E-00e). Em 30/11/2026, os DPAs públicos de OpenAI, Anthropic, Vercel, Cloudflare, Sentry, Resend, Langfuse e TypeSafe não citam a LGPD nem as cláusulas da ANPD; só o Google Cloud cita.
- Ao mudar o texto de um documento publicado, subir a versão no topo e avisar os clientes conforme o Contrato de Operador, cláusula 7.

## Nota: cláusulas-padrão contratuais da ANPD (transferência internacional)

- A LGPD (art. 33) só permite transferir dados pessoais para fora do Brasil com um mecanismo válido. Para nós, os candidatos são: cláusulas-padrão contratuais (art. 33, II, "b"), consentimento específico e destacado (art. 33, VIII, impraticável como base única) ou provedor que processe no Brasil.
- A **Resolução CD/ANPD 19/2024** (23/08/2024) aprovou o Regulamento de Transferência Internacional e, no Anexo II, as **cláusulas-padrão contratuais**. Elas devem ser incorporadas **sem alteração** ao contrato entre exportador e importador. O prazo para incorporar as cláusulas aos contratos foi de 12 meses da publicação (art. 2º, parágrafo único; até 23/08/2025, já vencido, sem prorrogação encontrada).
- Pela resolução, cabe ao **controlador** (o cliente) verificar se há transferência internacional e se existe mecanismo válido; o operador (nós) auxilia. Na prática, quem contrata os provedores somos nós, então as cláusulas precisam estar no nosso contrato com cada suboperador fora do Brasil (Vercel, provedores de modelo, TypeSafe, Langfuse, Sentry, Axiom e Cloudflare, conforme o local confirmado em [suboperadores.md](suboperadores.md)).
- Provedores estrangeiros raramente assinam o texto da ANPD sem negociação. Se algum recusar, as saídas são: trocar de provedor, processar no Brasil, ou minimizar o dado antes do envio (já mascaramos nome e telefone nos traços do Langfuse, mas o texto da conversa vai ao modelo).
- Até a data da pesquisa 01 não havia decisão de adequação de país nem cláusulas equivalentes aprovadas pela ANPD (não verificado atualmente).
- O texto oficial do Anexo II (lido em 30/11/2026) e os quadros de preenchimento estão em [transferencia-internacional.md](transferencia-internacional.md).
- **Pendência operacional:** conferir a versão vigente da resolução e do Anexo II ao incorporar as cláusulas aos contratos.
