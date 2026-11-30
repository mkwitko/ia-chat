# Preço (decisão do dono, 30/11/2026)

Substitui a decisão de 25/11 (sem implantação, 14 dias grátis). O dono decidiu: **implantação R$ 497 uma vez, sem teste grátis, paga desde o primeiro mês**. Este arquivo registra a decisão, o que o painel simulado disse sobre ela e como reduzir o atrito sem mudar o preço. Valores em R$ (as ferramentas imprimem "$").

## 1. A tabela

| Plano | Mensal | Conversas/mês | Excedente | Profissionais | À venda |
|---|---:|---:|---:|---|---|
| Essencial | R$ 197 | 300 | R$ 0,40 | 1 | sim (entrada) |
| Agenda | R$ 297 | 500 | R$ 0,40 | 1 | sim (destaque) |
| Pro | R$ 497 | 1.000 | R$ 0,35 | 1 | sim (desde 30/11; recursos não lançados aparecem como "em breve" no plano) |
| Clínica | R$ 697 | 1.000 (+250 por profissional extra) | R$ 0,35 | 2 incluídos; +R$ 147/mês cada | sim (desde 30/11; idem) |

- **Implantação:** R$ 497, uma vez, em qualquer plano. Inclui configuração feita com o dono a partir de um áudio, importação do histórico de conversas e ajuste no simulador.
- **Sem teste grátis.** Sem fidelidade: cancela quando quiser e usa até o fim do mês pago.
- **Meta:** paga pelo cliente direto à Meta. Exemplo: 400 conversas no mês ≈ R$ 55.
- **Implantação em 2x sem juros** (decisão do dono, 30/11/2026): R$ 248,50 com o 1º mês e R$ 248,50 com o 2º. Primeiro pagamento do Essencial: R$ 445,50.
- **Garantia da implantação** (decisão do dono, 30/11/2026): se o assistente não estiver atendendo pacientes em 7 dias úteis depois do pagamento da implantação, por motivo nosso, devolvemos os R$ 497. Devolução manual pelo operador.
- Fonte única de mensalidades, implantação, parcelas e prazo da garantia: `packages/core/src/plans.ts` (`PLANS`, `SETUP_FEE`, `SETUP_FEE_INSTALLMENT`, `SETUP_GUARANTEE_BUSINESS_DAYS`).

## 2. O que o painel simulado disse (20 compradores, 30/11/2026)

- **0 compram, 20 passam** (v2, 25/11: 0 de 18). Motivos: confiança 15, preço 5.
- **15 de 20 citaram a implantação de R$ 497**; 11 de 20 pediram teste, reembolso ou período de aprovação. Ex.: "R$ 297 por mês mais R$ 497 de implantação é muito para mim... não pago isso adiantado." (P002)
- Van Westendorp: faixa aceitável **R$ 97,63 a R$ 295,77**; indiferença R$ 149,41. Medianas: barato R$ 127, caro R$ 247, caro demais R$ 350.
- Leitura: Essencial (R$ 197) dentro da faixa; Agenda (R$ 297) no limite de cima. A implantação soma ao "caro": o primeiro pagamento do Agenda é R$ 794 (R$ 297 + R$ 497), mais que o dobro do "caro demais" mediano.
- Compradores simulados exageram objeção de preço de entrada e não preveem conversão. Serve para saber o que responder, não para decidir.

## 3. Recomendação (sem mudar o preço do dono)

1. **Garantia da implantação:** "Se em 7 dias úteis depois do seu áudio o assistente não estiver atendendo, devolvemos os R$ 497." Custo esperado baixo (a configuração é nossa); ataca a objeção n.º 1. **Decidido pelo dono (30/11/2026), contando 7 dias úteis do pagamento da implantação.**
2. **Ver antes de pagar:** na conversa de convite, mostrar o simulador respondendo com o serviço e o preço do próprio profissional (cadastro rápido feito pelo fundador). Já é o que o painel pede ("ver funcionando com meus próprios dados"). Custo: 15 minutos do fundador.
3. **Aprovar antes de enviar como recurso padrão do primeiro mês**, apresentado como controle, não como "fase". Responde a "e se errar?".
4. **Implantação em 2x sem juros** (cartão ou Pix). Primeiro pagamento do Essencial cai de R$ 694 para R$ 445,50. **Decidido pelo dono (30/11/2026).**
5. Na página, ancorar o primeiro mês do **Essencial: R$ 197 + R$ 497**. Não usar "de R$ X por R$ Y".

## 4. Teste com compradores reais

Nas 10 primeiras conversas de convite: metade com garantia da implantação, metade sem (se o dono aprovar a garantia). Medir quem paga a implantação. Linha de sucesso: 3 de 10 pagam. Abaixo disso, revisar a implantação antes de mexer na mensalidade.

## Onde entra

Feito em 30/11/2026: `packages/core/src/plans.ts` (taxa, parcelas, garantia, os 4 planos à venda), cobrança no Asaas (`apps/api/src/billing`), painel (Assinatura, Conta, Início), `docs/spec/01`, `05`, `09`, `10`, `README` (H-54) e `docs/legal/termos-de-uso.md` (versão 1.1). O site lê os valores de `plans.ts`.
