# Expansão para outros segmentos

Data: 09/12/2026. Pedido do dono: plano completo para atender vários segmentos. **Preço não muda** (decisão do dono, 09/12/2026, H-154): os quatro planos, a taxa de implantação e as regras de cobrança seguem como estão em [01](../spec/01-produto-e-planos.md). As etapas estão em [TASKS.md](TASKS.md), Fase 7 (SEG-xx). A pesquisa de mercado usa o prompt do Anexo A (enviado também ao GPT) e a nossa própria, antes de escolher a ordem final.

## O que já existe (levantamento do código, 09/12/2026)

O núcleo não é de saúde. A expansão é, na maior parte, dado e texto, não arquitetura nova.

| Capacidade | Situação | Onde |
|---|---|---|
| Template por segmento (serviços, FAQ, política) | Feito: 17 áreas, inclusive salão, estética, pilates, personal, "outra" | `packages/core/src/onboarding/templates-data.ts`, `templates-more-data.ts` |
| Política por segmento (`sensitivity`, `vocabulary`, urgência, termos proibidos, retorno, funil) | Feito; sem linha de política vale saúde e "paciente" | `packages/core/src/policy.ts`, tabela `specialty_policies` |
| Regras clínicas só com `sensitivity = health` | Feito em M-02 | `HEALTH_RULES` em `rules.ts`, `validate.ts`, `prefilter.ts` |
| Mais de uma área no mesmo negócio (H-68) | Feito: regras de segurança somadas | `mergePolicies` |
| Vários profissionais, serviços por profissional, escolha do profissional | Feito | `Professional`, `ProfessionalService`, `professional-tools` |
| Agendar para outra pessoa | Feito (H-118, H-150, H-152) | `third-party.ts` |
| Lembrete, retorno, reativação, lista de espera, avaliação, indicação | Feito | Fase 6 e REC-xx |

## O que falta

| # | Lacuna | Quem precisa | Tamanho |
|---|---|---|---|
| 1 | "Paciente" e "consulta" fixos no texto: cerca de 96 ocorrências no painel e 73 no worker e na IA, inclusive nomes de ferramenta (`listar_agendamentos_do_paciente`) e o campo `situacao_sinal` | Todos fora de saúde | Médio |
| 2 | Bateria de avaliação, cenários do lab e gabarito só de saúde | Todos | Médio |
| 3 | Site, demonstração e textos legais só de saúde; nome "Consultório Aberto" (H-30, decisão em aberto) | Todos fora de saúde | Médio |
| 4 | Um agendamento tem um único serviço (`appointments.service_id`): "corte + barba" não soma duração | Salão, barbearia, estética | Médio |
| 5 | Quem é atendido é sempre o contato ou outra pessoa por nome; não há cadastro de dependente (pet, filho) com atributos (porte, raça, idade) | Pet shop, banho e tosa, pediatria, aulas infantis | Grande |
| 6 | Um horário atende uma pessoa: não há turma com vagas | Pilates em grupo, academia, aulas, cursos | Grande |
| 7 | Regra própria de segmento além de listas de termos (ex.: teste de mecha antes de química, vacina em dia no banho e tosa) | Beleza, pet | Pequeno |
| 8 | Proteção contra falta sem sinal: o Pix do paciente foi removido (09/12/2026); sobra o lembrete reforçado (REC-04) | Salão, estética | Fora deste plano: depende do Asaas |

## Ondas

Critério de ordem: segmento que entra com menos código novo e menos risco primeiro. A pesquisa (SEG-00) pode trocar a ordem dentro de cada onda, não entre ondas.

1. **Onda 1: saúde vizinha e bem-estar.** Fisioterapia, psicologia, nutrição, odontologia, estética, massoterapia, acupuntura, podologia. Templates já existem. Falta: lacunas 1, 2 e 3 (só o que cada página precisar) e a norma de cada conselho (CFO, CFP não verificados; CFN veda preço).
2. **Onda 2: beleza.** Salão, barbearia, manicure, sobrancelha e cílios. Falta: lacunas 1 a 4 e 7. `sensitivity = none`.
3. **Onda 3: dependente e turma.** Pet shop e banho e tosa, pilates em grupo, personal, aulas. Falta: lacunas 5 e 6. Só com demanda medida na Onda 2.

## Regras que valem para todas as ondas

- Nenhum `if` por segmento no código compartilhado: o comportamento vem do template e da política (spec 11).
- Segmento novo só abre com: política preenchida, norma do conselho ou da categoria revisada, bateria do segmento aprovada no modo grátis (`--free`) e página no site.
- Sem chamada paga de IA sem autorização do dono (decisão de 09/12/2026). A bateria de cada segmento roda no modo grátis; a medição paga é pedida à parte, com estimativa.
- Dados de teste fictícios. O limite de dado de saúde vale para todo segmento com `sensitivity = health`.
- Preço igual para todos os segmentos (H-154). O que muda é o template, o texto e o argumento de venda, nunca o valor.

## Venda por segmento

- **Piloto por onda:** 3 a 5 negócios do segmento, com indicação do piloto e de contadores; a linha de base da spec 11 vale igual.
- **Argumento sem mudar preço:** a mensalidade se paga com N atendimentos recuperados por mês; a página do segmento mostra a conta com o preço médio do serviço (calculadora existente em `apps/site/src/pages/calculadora.astro`).
- **Métricas para passar de onda:** conversão de lead em agendamento, faltas e "resolvidas sem humano" do segmento, comparadas com a linha de base, mais o número de negócios pagando.

## Decisões em aberto do dono

1. Nome do produto (H-30): marca única com subtítulo por segmento, ou marca nova para os segmentos fora de saúde.
2. Ordem dentro das ondas, depois da pesquisa.
3. Renomear as ferramentas do modelo para termos neutros (exige regravar as fitas do lab) ou manter os nomes e trocar só o texto que a pessoa lê. Recomendação: renomear, porque o nome da ferramenta puxa o modelo a escrever "paciente".

## Resultado da pesquisa (09/12/2026)

A pesquisa do GPT voltou e está resumida em `founder/comercial/05-expansao.md`. Mudanças neste plano: banho e tosa sobe de prioridade e vira o primeiro da Onda 3, antes das turmas; fonoaudiologia entra na Onda 1; recurso físico (sala, cadeira, equipamento) e sessões em série ficam registrados para avaliar. Os números da pesquisa ainda precisam ser conferidos na fonte (SEG-00).

## Anexo A: prompt de pesquisa (GPT e nossa)

```text
Você é analista de mercado. Faça uma pesquisa profunda, com fontes, sobre o Brasil.

Produto: assistente de IA no WhatsApp para negócios de serviço com hora marcada. Responde clientes, informa serviços e valores cadastrados pelo dono, agenda, remarca, cancela, manda lembrete, recupera quem sumiu, pede avaliação e passa a conversa para uma pessoa quando precisa. Hoje atende profissionais de saúde autônomos. Planos fixos: R$ 197, R$ 297, R$ 497 e R$ 697 por mês, mais taxa de implantação de R$ 497. Os preços NÃO vão mudar; avalie o encaixe do segmento nesses preços, não proponha preço novo.

Segmentos a avaliar (acrescente até 5 que você ache melhores, com motivo): fisioterapia, psicologia, nutrição, odontologia, estética, massoterapia, acupuntura, podologia, salão de beleza, barbearia, manicure, sobrancelha e cílios, pet shop e banho e tosa, clínica veterinária, pilates, personal trainer, academia pequena, escola de idiomas e aulas particulares, tatuagem, oficina mecânica e estética automotiva.

Para cada segmento, responda:
1. Tamanho: número de negócios ativos no Brasil (CNAE, IBGE, RAIS, Sebrae, Receita) e quantos são autônomos ou pequenos (até 9 pessoas). Diga a fonte e o ano.
2. Uso do WhatsApp para agendar: evidência de que o cliente marca pelo WhatsApp, volume típico de mensagens por dia, horário em que chegam.
3. Dores: perda de cliente por demora na resposta, faltas, remarcação, retorno. Números com fonte; o que for estimativa, marque como estimativa.
4. Concorrentes: ferramentas que o segmento já usa (agenda, sistema de gestão, chatbot), com preço público e o que fazem no WhatsApp. Link para cada preço.
5. Capacidade de pagar: faturamento mensal típico do negócio pequeno e ticket médio do serviço. Quantos atendimentos recuperados por mês pagariam o plano de R$ 197 e o de R$ 297.
6. Regras: conselho profissional ou norma que limite publicidade, informação de preço ou atendimento por mensagem; dados sensíveis pela LGPD; categoria restrita na política do WhatsApp Business.
7. Particularidades da conversa: o que o assistente precisa saber fazer nesse segmento e que um consultório não pede (ex.: vários serviços no mesmo horário, escolha do profissional, dados do pet, turma com vagas, orçamento por foto).
8. Canais de aquisição: associações, sindicatos, eventos, influenciadores, fornecedores, contadores; quais dão acesso a muitos negócios de uma vez.
9. Sazonalidade e risco de cancelamento da assinatura.

Saída:
- Uma tabela com uma linha por segmento e notas de 1 a 5 para: tamanho, dor, capacidade de pagar nos preços atuais, facilidade de venda, pouca adaptação do produto, risco regulatório (5 = menor risco). Coluna final com a soma.
- Ranking dos 5 melhores, com o argumento de venda de uma frase para cada um.
- Para os 5 melhores, os 3 recursos que faltariam para vender bem.
- Lista de fontes com link. Não invente número: sem fonte, escreva "sem dado".
```
