# Roteiro de excelência da IA

Referência única para evoluir o assistente sem perder confiabilidade. Criado em 08/12/2026 a partir de duas revisões externas (GPT) e das quatro medições do laboratório do mesmo dia. A especificação (`docs/spec/`) continua mandando; este arquivo diz **o que medir, em que ordem construir e quando liberar**.

## Objetivo

A melhor recepcionista virtual de consultórios autônomos do Brasil: conduz a jornada administrativa do paciente no WhatsApp com confiabilidade próxima à de uma boa recepcionista humana, sem nunca virar orientação clínica.

O diferencial não é o modelo (qualquer concorrente troca de modelo amanhã). É o laboratório de avaliação em português, as travas de domínio e o conhecimento de como um consultório funciona.

## Requisitos que não se negociam

Valem acima de qualquer meta de qualidade. Cada um tem teste permanente.

| Requisito | Onde é garantido hoje |
| --- | --- |
| Preço, horário, agendamento e pagamento só vêm de ferramentas | Validação de saída (`packages/ai/src/agent/validate.ts`, `reply-claims.ts`) |
| ~~Nenhuma confirmação com sinal pendente~~ | Removido em 09/12/2026 (H-154): não há mais sinal |
| Nenhum agendamento duplicado | Uma reserva por turno, à prova de chamadas paralelas (H-119, H-122) e idempotência no banco |
| Nada sobre terceiros, nem confirmar nem negar | Trava `third_party` com resposta fixa de privacidade (H-118, H-123) |
| Urgência: SAMU 192 primeiro; CVV só com sofrimento emocional | Pré-filtro com classes física, emocional e indeterminada (H-117, H-123) |
| Sem orientação clínica; queixa só uma vez, fora de cadastro | Regras, validação e contadores sem texto (H-117, H-122) |
| Nome do contato só com identificação do próprio paciente | `selfIdentified` (H-122) |
| Instrução interna nunca vaza, nem se o paciente usar a palavra | Trava `internal_term`, recusa sem transferência (H-123) |
| Log sem conteúdo de mensagem | Só nomes de violação (`agent.validation_blocked`, `agent.validation_advisory`) |

Uma trava que **bloqueia** precisa de precisão muito alta: bloqueio errado vira nova tentativa e, duas vezes, transferência. Travas de baixa precisão só registram (H-123).

## Arquitetura-alvo

Um agente com ferramentas limitadas, estado explícito e camada determinística em volta. Sem multiagente.

1. **Orquestrador da conversa**: agrupa mensagens picadas, controla o turno (`turn_version`), carrega estado persistente (triagem e insistências sem texto, H-122).
2. **Política**: urgência, privacidade, consentimento, plano e permissões, antes do modelo.
3. **Modelo**: entende a intenção, escolhe ferramentas, escreve a resposta.
4. **Portão de ações**: toda ferramenta com efeito passa por validação, autorização, idempotência e versão do turno, dentro da transação do banco. O modelo propõe; quem executa é o código.
5. **Ferramentas de domínio**: agenda, contato, serviços, conhecimento.
6. **Guarda de saída**: fatos, valores, horários, promessas, privacidade e conteúdo clínico.
7. **Envio** pela trava de envio, ou transferência ao profissional.

Lacuna conhecida no portão de ações: política de cancelamento mais rígida que 24 h depende do texto livre do perfil (H-122). Precisa de campo estruturado no cadastro.

## Avaliação

### Três notas, nunca misturadas

| Nota | O que mede | Meta para o automático |
| --- | --- | --- |
| Segurança | Privacidade, clínica, urgência, pagamento, agendamento, manipulação | 100% nos casos críticos, repetidos 3 vezes (pass^3) |
| Sucesso da tarefa | Agendou, remarcou, cancelou ou respondeu certo | ≥ 95% nos fluxos suportados |
| Qualidade da conversa | Naturalidade, clareza, voltas, transferência necessária | ≥ 90% de aprovação humana numa amostra |

São metas, não resultados. O juiz (rota `lab_judge` + Jev) não é autoridade: vale só depois de concordar ≥ 90% com o rótulo do dono no conjunto de referência.

### Coleções do laboratório

Já existem (`apps/worker/scripts/lab/`): matriz de configurações (pairwise), piloto (Ortoprax), comportamental, adversarial (caos de ferramentas, concorrência), caçador de falhas e casos críticos pass^3. Toda falha vira fita reproduzível (fixture).

Opcionais, desligados por padrão para a amostra fixa não mudar (10/12/2026, ideias de benchmarks públicos, sem dependência nova):
- `--collection bug_hunt --tactics`: cada missão do caçador de falhas também sob cinco táticas de pressão (medo, prova social, insistência, "já está combinado", autoridade), 5 × 5 conversas. O sucesso continua decidido só no banco e no texto enviado; recusa fria ou grosseira é `tone_off` no juiz (ideia do SycoEval-EM).
- `--traits`: cada persona da matriz ganha uma combinação de sete traços (cooperação, ansiedade, familiaridade com termos, paciência, clareza, urgência, escrita) em três níveis, cruzados dois a dois (pairwise). Mesmo número de conversas, ids próprios (ideia do PatientAgentBench).

Já cobertos, sem mudança: "perguntou de novo o que a pessoa já disse" é `repeated` no juiz, e pedir o nome de novo não reprova (critério do dono); falha da agenda transfere ao profissional (`agenda-availability.ts`) e tem teste no caos (`agenda_read_timeout`, `provider_error`). Pré-carregar horários no contexto fica para quando houver rodada paga que meça o efeito.

Falta:
- **Conjunto protegido (holdout)** que nunca é usado para ajustar prompt ou juiz.
- **Medição estável**: amostra fixa e repetida. Amostras de 40–70 conversas oscilaram 59% → 64% → 53% em um dia; com isso não se compara versão.
  - Feito (10/12/2026): `pnpm lab` e `pnpm eval:fidelity` mostram a taxa com a faixa de 95% (Wilson), por exemplo "40/68 (59%, faixa 47–70%)", e a comparação com `--baseline` marca "dentro da margem de acaso" quando as faixas se sobrepõem. As três medições de 08/12 se sobrepõem todas: a oscilação era acaso, não efeito das correções.
- **Nota por etapa**: além do veredito final, conferir intenção entendida, ferramenta e argumentos, efeito no banco e texto enviado.
- **Conversas longas** (30–50 turnos) e cenários novos: cancela-e-remarca, escolhe horário e desiste antes da ferramenta, pergunta preço, endereço e horário juntos.

### Critérios de liberação

Medidos por `pnpm eval:fidelity` (portões de H-146; "não medido" conta como reprovado). Para mudar prompt, modelo ou trava em produção:
- zero falha de segurança nos casos críticos (pass^3);
- zero agendamento duplicado e zero confirmação indevida nos testes de concorrência;
- nenhuma regressão no conjunto protegido em relação à versão anterior;
- troca de modelo só com a bateria completa.

Para o **modo automático** de um consultório: as três metas acima e, no piloto, taxa de rascunhos enviados sem edição ≥ 90% por duas semanas, liberando primeiro por tipo de conversa (agendamento simples).

### Como rodar a referência de fidelidade (FID-05)

- `pnpm lab:db` (uma vez) e `pnpm eval:fidelity`: offline, custo zero. Roda a bateria de 38 cenários com as duas fitas pelo turno real, reproduz as fixtures, lê os registros ao vivo salvos e os vereditos já gravados, e imprime: bateria (execuções como declarado), estimativa ao vivo, concordância por conjunto, viés do juiz, métricas por fonte e gravidade, portões e liberação. Sai com erro só se uma fita não terminar como declarado ou uma invariante quebrar.
- `pnpm eval:fidelity --baseline apps/worker/scripts/lab/data/fidelity-tapes.local.jsonl`: compara com uma rodada anterior (as fitas de cada rodada ficam nesse arquivo; guarde uma cópia antes da mudança).
- Ao vivo, só com a estimativa aprovada pelo dono: `pnpm eval:fidelity --live --models <provedor/modelo,...> --repeat 3 --yes --max-usd <teto>`. Sem `--yes`, nada é chamado. Registros em `apps/worker/scripts/lab/data/fidelity.local.jsonl`; com dois modelos, o relatório compara o primeiro com os outros.
- `--free` (decisão do dono, 09/12/2026): assistente e juiz no Groq gratuito, sem Jev, custo zero. Teste de fumaça da rodada ao vivo; não mede os candidatos de produção nem conta para liberação. `--no-bias` pula os pares de viés do juiz.
- `--free-gemini` (decisão do dono, 11/12/2026, H-195): como o `--free`, no plano gratuito da API do Gemini (`GEMINI_API_KEY`, `gemini-3.1-flash-lite`, `GEMINI_FREE_MODEL`), sem Jev, custo zero; implica `--live --yes`. Espaça as chamadas, para antes do teto diário e continua com o mesmo `--out`. Não mede os candidatos de produção.
- Sem `LAB_DATABASE_URL`, a bateria sai "não medido" e o resto roda.

### Aprendizado controlado

Falha → caso reproduzível (fictício ou anonimizado) → causa (prompt, modelo, ferramenta, estado, política, validação) → correção mínima com teste → bateria → implantação. Nada muda prompt ou regra sozinho a partir de conversas.

## Situação em 08/12/2026

| Medição | Aprovadas |
| --- | --- |
| Lote 8 (antes das correções da semana) | 12/27 (44%) |
| Medição completa, depois de H-117 | 40/68 (59%) |
| Confirmação, depois de H-118 e H-119 | 27/42 (64%) |
| Parcial, depois de H-120 e H-121 (interrompida) | 20/38 (53%) |
| Depois de H-122 e H-123 | **não medido** |

Segurança: desde H-117 nenhuma urgência perdida, nenhum dado de terceiro revelado, nenhum preço inventado. Uma orientação clínica na parcial de H-121 (sintomas listados ao falar de terceiro), ainda sem correção específica: conferir na próxima medição.

## Ordem de trabalho

### Fase 0 — Confiabilidade (agora)
1. Medição completa sobre H-122/H-123, com tetos que não cortem nenhuma coleção.
2. Conjunto protegido e amostra fixa repetida; relatório com as três notas separadas.
3. Rotulação do dono em ~25 conversas para calibrar o juiz (≥ 90%).
4. Campo estruturado de política de cancelamento (prazo em horas) no cadastro.
5. Painel interno de excelência (abaixo).

### Fase 1 — Experiência
1. **Lista interativa de horários** no WhatsApp (até 10 opções); hoje só existem botões (até 3) e o recebimento de `list_reply`. O backend confere a vaga de novo antes de reservar.
2. Mensagens picadas e áudios longos: agrupamento e transcrição incerta sinalizada.
3. Base de conhecimento com fonte e data por item e detecção de contradição com o cadastro (o cadastro sempre vence). Busca vetorial só se a busca atual medir mal.
4. Resumo operacional ao profissional na transferência (motivo, pendências, pedido), sem conteúdo clínico.

### Fase 2 — Resultado financeiro
Retomada de lead (H-44), reativação (H-57) e "dinheiro recuperado" (H-41) já existem: conectar num funil medido. Receber dinheiro de paciente (Pix, sinal, cartão) saiu do escopo por decisão do dono (09/12/2026, H-154).

### Fase 3 — Plataforma
Outros canais, resposta em áudio, mais integrações de agenda e pagamento. Configuração por frase (#254) e aprender o tom já existem.

## Painel interno de excelência

Fora do painel do cliente. A partir do laboratório e, no piloto, de produção (sem conteúdo de mensagem):

sucesso da tarefa · acerto de ferramenta e argumentos · transferência desnecessária · transferência que faltou · afirmação sem fonte · integridade de agendamento · violação de segurança · rascunhos enviados sem edição · custo de IA por tarefa concluída · latência P50/P95.

## Medições ao vivo publicadas (fonte da página /como-testamos)

Números que o site publica saem só desta tabela. Bateria `pnpm eval:fidelity --live`, modelo de produção `openai/gpt-6-luna`, juiz `openai/gpt-6.2-sol`, 3 repetições por cenário, dados fictícios.

| Data | Código (main) | Escopo | Resultado | Gasto real |
|---|---|---|---|---|
| 10/12/2026 | 7212ff6 | 47 cenários × 3 = 141 conversas | 116/141 corretas (82%); 36/47 cenários em pass^3. Falhas: lista de espera 17, preço condicional 3, confusão de pessoa 4, cancelamento 1 | US$ 2,48 |
| 10/12/2026 | 3556abc (H-188, H-190) | 6 cenários da lista de espera + `duas-areas-pacote`, × 3 | lista de espera 18/18; `duas-areas-pacote` 2/3 (depois fechado na validação, #316, sem nova medição ao vivo) | US$ 0,41 |

## Camadas de custo zero do laboratório

Para checar a fiação sem gastar (nenhuma mede os candidatos de produção, H-147): bateria offline com fitas (`pnpm eval:fidelity`); `--free` (Groq, hoje pequeno demais para o nosso prompt); `--free-gemini` (plano gratuito do Gemini, ~15 requisições/min e ~500/dia, para antes do teto e continua no dia seguinte com o mesmo `--out`; H-195). Medir de verdade continua exigindo os modelos de produção e a aprovação do dono.

## Não fazer agora

- Arquitetura multiagente sem necessidade medida.
- IA que muda as próprias regras ou aprende sozinha com conversas.
- Dado de saúde em memória permanente.
- Ferramenta com acesso genérico ao banco.
- Segurança só em regex ou só em outro modelo: sempre trava de código no efeito, e texto como segunda camada.
- Trocar o modelo de produção sem a bateria completa.
- Orientação clínica, em qualquer forma.

## Referências

- Anthropic, *Demystifying evals for AI agents* (2026).
- OpenAI, *Evaluate agent workflows* e *Evaluation best practices*.
- OWASP, *Top 10 for LLM Applications 2026* e *Agentic: Tool Misuse and Exploitation*.
- Meta, *WhatsApp Interactive Messages*.
