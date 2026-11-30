# Teste de carga: rajada de webhooks

Script: `apps/api/scripts/load-webhooks.ts`. Cria 100 clientes fictícios (nome "Carga (fictício)", slug `load-*`, um canal e uma rota cada), sobe a API real numa porta local (Postgres de verdade, validação de assinatura, roteamento por `phone_number_id`, gravação do bruto em `inbound_events`) e dispara webhooks assinados com concorrência fixa. A fila é um contador: nenhum job chega a worker e nenhum modelo é chamado, então não há custo nem dado real.

```bash
pnpm exec node --env-file=.env apps/api/scripts/load-webhooks.ts [clientes] [mensagens por cliente] [concorrência]
```

Sai com código 1 se alguma resposta não for 200 ou se o número de eventos gravados ou enfileirados for diferente do enviado. Os clientes ficam no banco de desenvolvimento (poucas linhas cada).

## Resultado (30/11/2026, notebook de desenvolvimento, Postgres local em 127.0.0.1:55432)

Padrão: 100 clientes, 5 mensagens cada, concorrência 50.

| Métrica | Valor |
|---|---|
| Requisições | 500, todas 200 |
| Duração | 1,4 s (357 req/s) |
| Latência p50 / p95 / p99 | 121 / 274 / 390 ms |
| Eventos gravados / enfileirados | 500 / 500 (nenhuma perda, nenhuma duplicata) |

A resposta ao webhook segue dentro do que a Meta exige (resposta rápida, sem IA na requisição). O piloto vai ter dezenas de mensagens por hora; a rajada acima é cerca de 1000 vezes o tráfego esperado.

Limites desta medição: máquina de desenvolvimento, não o servidor de produção (ARM, 2 vCPU, compartilhado); fila simulada, sem o custo do pg-boss; sem o processamento do worker. Repetir no servidor de produção antes do primeiro cliente além do piloto.
