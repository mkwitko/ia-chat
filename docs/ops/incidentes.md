# Procedimento de incidente

Vale para incidente de segurança (vazamento, acesso indevido, segredo exposto) e para queda grave (sistema fora, dado perdido). Operação do dia a dia, deploy, backup e restauração estão em [producao.md](producao.md); esta página diz o que fazer quando algo dá errado. Base legal: `docs/spec/06-seguranca-e-lgpd.md` (RN-35, RN-38) e cláusula 10 de `docs/legal/contrato-de-operador.md`.

## Quem decide

Piloto: o dono do produto é o encarregado e quem decide tudo. Se ele estiver fora do ar por mais de 2 horas durante um incidente grave, derrube o que estiver vazando (passo 2) e espere; não conserte sozinho o que não entende.

## Prazos

| O quê | Prazo |
|---|---|
| Isolar e conter | assim que souber, antes de investigar |
| Avisar o profissional (controlador) afetado | até 24 h depois de saber, mesmo com informação incompleta (contrato, 10.1) |
| Ele avisa a ANPD e os pacientes, se o risco for relevante | 3 dias úteis (art. 48 da LGPD; Resolução CD/ANPD 15/2024); nós ajudamos |
| Fechar o registro do incidente | até 7 dias depois de resolvido |

## Passo a passo

1. **Confirmar e anotar a hora.** Abra o registro (modelo abaixo) com a hora em que soube. Não apague nada: logs, linhas do banco e mídias ficam como estão.
2. **Conter.** Escolha o mínimo que para o dano:
   - Segredo exposto: troque-o agora, conforme a seção 7 de [producao.md](producao.md), e revogue o antigo no provedor.
   - Conta ou sessão suspeita: desative o usuário e force novo login (trocar `BETTER_AUTH_SECRET` derruba todas as sessões).
   - Canal de WhatsApp comprometido: desconecte o canal do cliente no painel e revogue o token na Meta.
   - Comportamento do assistente errado ou perigoso: ponha o tenant em "aprovar antes de enviar" ou desligue os envios (trava de envio, `control`).
   - Vazamento em andamento sem causa clara: `docker compose -f docker-compose.prod.yml stop api worker`. O Cloudflare Tunnel continua de pé, mas nada responde; é melhor do que seguir vazando.
3. **Medir o alcance por tenant.** O RLS e a auditoria permitem responder "quais clientes e quantos contatos":
   - `audit_log` e "Erros recentes" em `/operador` mostram quem fez o quê (sem conteúdo de mensagem, RN-38).
   - Acessos do operador a tenants ficam registrados com motivo e prazo (RN-35).
   - `inbound_events`, `messages` e `ai_usage` por `tenant_id` e janela de tempo dizem o que foi tocado. Consulte com o papel de manutenção e anote só contagens e identificadores, nunca o texto.
   - Se faltar prova, assuma o pior caso: todos os tenants do servidor.
4. **Avisar o controlador** (o profissional dono de cada conta afetada) em até 24 h, pelo WhatsApp do suporte ou e-mail, usando o modelo abaixo. Nunca cole dado de paciente na mensagem.
5. **Corrigir a causa.** Correção em PR com teste que reproduz o problema; se o dado foi exposto por falha de isolamento, adicione o caso ao teste de RLS.
6. **Recuperar.** Se houver perda de dado: restauração em ponto no tempo, seção 6 de [producao.md](producao.md). Confira as contagens depois (`scripts/row-counts.sql`).
7. **Fechar.** Preencha o registro, atualize a especificação se uma regra mudou e guarde o registro por 5 anos.

## Quando a queda não é vazamento

Sistema fora ou lento, fila parada, canal desconectado: veja `/ready` da API e do worker, os logs (`docker compose -f docker-compose.prod.yml logs -f api worker`) e "Erros recentes" em `/operador`; a seção 8 de [producao.md](producao.md) lista o dia a dia. Se algum cliente ficou sem resposta, avise-o mesmo sem vazamento, dizendo o período e que as mensagens recebidas foram guardadas e respondidas depois (o webhook guarda o bruto antes de processar, RF-21).

## Modelo de registro (interno)

- Quando soube / quando começou / quando foi contido:
- O que aconteceu (sem dado de paciente):
- Tenants afetados (identificadores) e tipo de dado (cadastro, texto de mensagem, mídia, segredo):
- Causa:
- O que foi feito para conter e corrigir:
- Quem foi avisado e quando:
- O que muda para não repetir:

## Modelo de aviso ao profissional

> Assunto: Aviso de incidente de segurança no Consultório Aberto
>
> Em [data e hora] identificamos [o que aconteceu, em uma frase]. Isso pode ter afetado [tipo de dado] de [quantos] contatos da sua conta, entre [início] e [fim]. Já fizemos [medidas tomadas]. Recomendamos que você [medida recomendada, por exemplo trocar a senha]. Se for necessário comunicar a ANPD e os pacientes, ajudamos com o texto e os dados. Contato: [nome, WhatsApp, e-mail]. Voltaremos a escrever até [data] com a conclusão.

## Pedido de apagamento de um titular

Um paciente pede que apaguem as mensagens dele (RF-61): o profissional abre a ficha do cliente e usa `DELETE /api/customers/:id/messages` (apaga texto, mídia no R2, leituras de imagem e resumo; fica autor, tipo, horário e status, mais uma linha de auditoria sem conteúdo). Responda ao titular em até 15 dias. Os backups guardam o dado até saírem da retenção (cerca de 28 dias); diga isso a ele.
