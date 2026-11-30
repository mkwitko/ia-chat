# CFO (30/11/2026)

Revisão com as decisões do dono de 30/11/2026: **implantação de R$ 497 (uma vez), sem teste grátis**, Essencial R$ 197 como entrada. Valores em R$ (a ferramenta imprime "$"). "Cliente-mês pagante a day" = clientes pagantes no mês (dias por mês = 1). Fontes em `cfo-sources.md`. Projeção, não resultado. Não é aconselhamento financeiro, fiscal ou jurídico: um contador confere regime, pró-labore e impostos antes de qualquer dinheiro mudar de mão.

## Nota do CFO

- **Ticket médio:** R$ 250 (antes R$ 280). Com o Essencial como porta de entrada, a mistura tende a ficar entre R$ 197 e R$ 297. Suposição; medir com os 10 primeiros pagantes.
- **Margem mensal:** cada cliente deixa R$ 199,50 (80%) depois dos custos dele. Com 30 clientes, 64% depois de tudo. Equilíbrio: 6 clientes.
- **Implantação (calculada fora da ferramenta, que só aceita um preço por unidade):** R$ 497 por cliente novo; líquido R$ 465,19 (imposto ~6% e taxa de cobrança R$ 1,99). Mesmo ritmo (1 cliente no mês 1, 30 no mês 12, 30 clientes novos no ano): **R$ 13.956 no ano 1**. Custo real: 1 a 2 horas do fundador por cliente (tempo, não dinheiro).
- **Com a implantação, mesmo ritmo:** caixa necessário cai de R$ 6.145 para **R$ 4.397**; o gasto inicial volta no **mês 8** (sem implantação, mês 10); lucro operacional do ano 1 vai de R$ 13.731 para **R$ 27.688**.
- **Sem teste grátis:** some o custo de IA dos testes que não convertem (até 100 conversas, ~R$ 8 cada). Pouco dinheiro; o que importa é o efeito na conversão.
- **A linha a vigiar continua sendo o ritmo de entrada.** O painel simulado de 30/11 (20 compradores) não comprou nada e 15 de 20 citaram a implantação. A taxa só melhora o ano se não derrubar a conversão: com volume -20%, a parte mensal cai para R$ 8.225 e a implantação para ~R$ 11.165. Se o ritmo cair pela metade, o ano 1 fica no prejuízo da parte mensal e a implantação não cobre a diferença. Medir nos 10 primeiros convites antes de concluir.
- **Três jeitos de reduzir o risco sem mexer no preço:** 1. Garantia da implantação (devolve os R$ 497 se não estiver atendendo no prazo combinado): custo esperado baixo, ataca a objeção n.º 1. 2. Implantação em 2x sem juros. 3. Plano anual com implantação inclusa (antecipa caixa). As três precisam de decisão do dono.

# Unit economics: Consultório Aberto (assinatura mensal por cliente)

Every number below comes from the input file. Nothing is looked up or guessed.

## One cliente-mês pagante

| line | per cliente-mês pagante |
| --- | ---: |
| Price | $250.00 |
| IA + transcrição + mensagens utility, perfil médio 400 conversas (spec 07) | -$33.51 |
| Taxa de cobrança Asaas por boleto/Pix (spec 07, não verificada) | -$1.99 |
| Imposto sobre receita, Simples Nacional ~6% de R$ 250 (estimativa, confirmar com contador) | -$15.00 |
| **Contribution** (what each cliente-mês pagante leaves to pay the fixed costs) | **$199.50** (80%) |

## The margin that matters

Fixed costs: $1,150 a month (Outros custos fixos: domínio, e-mail, monitoramento (spec 07, US$ 100 a R$ 5,50) $550, Servidor Postgres próprio + backup R2 (estimativa, sem cotação) $300, Contador (estimativa, sem cotação) $300).

- **Break-even: 6 cliente-mês pagantes a day.** Below that you lose money every month.
- **Profit margin at your plan** (30 a day): **64%** of every sale, after every cost.
- Capacity: 60 a day.

## Year 1, month by month (mensalidade apenas; implantação na última coluna)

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

## What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 64% | 6 | $13,731 |
| Price -10% | 61% | 7 | $10,281 |
| Volume -20% | 61% | 6 | $8,225 |
| Unit costs +15% | 61% | 6 | $12,686 |

No red flags in these numbers. They are only as good as the inputs: check every cost against a real quote.
