# SMB-01: passada no navegador (360 px e 1280 px)

Data: 30/11/2026. Quatro estados por tela (RN-53, spec 10): carregando, vazio, erro, com dados. 3 telas x 4 estados x 2 larguras = 24 combinações, todas com screenshot.

Como foi feito: Chromium (Playwright), viewports 360x800 e 1280x800, banco local `ia_chat_smb01` com um consultório novo (conta criada pelo convite) e dados só fictícios. Vazio = consultório recém-criado; com dados = 8 clientes, 6 atendimentos e 8 conversas inseridos por SQL; carregando = resposta da API atrasada 5 s; erro = resposta 500 forçada na rota de dados da tela. Screenshots em página inteira (exceto "carregando": só a janela).

| tela | estado | 360 px | 1280 px | resultado | evidência | observação |
|---|---|---|---|---|---|---|
| Início | vazio | verificado | verificado | ok | `inicio-vazio-360.png`, `inicio-vazio-1280.png` | Quadro de configuração (0 de 6 passos) e convite para testar o assistente; sem rolagem horizontal. |
| Início | carregando | verificado | verificado | ok | `inicio-carregando-360.png`, `inicio-carregando-1280.png` | Esqueleto + "Carregando…" (/api/home atrasada 5 s). Quadro de configuração já aparece (vem de outra rota). |
| Início | erro | verificado | verificado | ok | `inicio-erro-360.png`, `inicio-erro-1280.png` | "Não conseguimos carregar o início." com o que fazer e "Tentar de novo" (/api/home forçada a 500; a tela tenta de novo por ~10 s antes de mostrar o erro). |
| Início | com dados | verificado | verificado | ok | `inicio-preenchido-360.png`, `inicio-preenchido-1280.png` | Precisa de você, "Veio ou faltou?" com Compareceu/Faltou, Hoje e "Ver como foi o mês". Alvos de toque >= 44 px. |
| Clientes | vazio | verificado | verificado | ok | `clientes-vazio-360.png`, `clientes-vazio-1280.png` | "Nenhum cliente ainda" com próxima ação; filtros em pílulas que quebram linha. |
| Clientes | carregando | verificado | verificado | ok | `clientes-carregando-360.png`, `clientes-carregando-1280.png` | Esqueleto das linhas (/api/customers atrasada 5 s). |
| Clientes | erro | verificado | verificado | ok | `clientes-erro-360.png`, `clientes-erro-1280.png` | LoadError com "Tentar de novo" (500 forçado); filtros continuam visíveis. |
| Clientes | com dados | verificado | verificado | ok | `clientes-preenchido-360.png`, `clientes-preenchido-1280.png` | 8 clientes fictícios, origens e status. Problema achado em 360 px: nome longo estourava a linha e escondia o selo de status; corrigido em customer-row.tsx (screenshot é pós-correção). |
| Resultados | vazio | verificado | verificado | ok | `resultados-vazio-360.png`, `resultados-vazio-1280.png` | "Ainda sem dados", contagens zeradas e "Ainda poucos dados" (nunca percentual). |
| Resultados | carregando | verificado | verificado | ok | `resultados-carregando-360.png`, `resultados-carregando-1280.png` | Esqueleto (/api/results atrasada 5 s). |
| Resultados | erro | verificado | verificado | ok | `resultados-erro-360.png`, `resultados-erro-1280.png` | LoadError com "Tentar de novo" (500 forçado); seletor de período continua. |
| Resultados | com dados | verificado | verificado | ok | `resultados-preenchido-360.png`, `resultados-preenchido-1280.png` | Denominadores à vista: "1 de 2 pessoas faltaram", "Falta marcar se 1 pessoa veio", "Aparece a partir de 5 pessoas... Até agora: 1". Abaixo de 5 casos sem percentual. |

## Verificações gerais

- Rolagem horizontal: nenhuma nas 24 combinações (`scrollWidth == clientWidth`).
- Alvos de toque: nenhum link ou botão do conteúdo abaixo de 44 px em 360 px. No computador, os itens da lateral têm 40 px de altura (uso com mouse; fica como observação).
- Texto estourando: um caso, corrigido (abaixo).
- Console: sem erros próprios das telas. Único erro: `GET /api/operator/me` responde 403 para quem não é operador (esperado, mas aparece como erro vermelho no console em toda página; sugestão: sondar sem poluir o console, fora do escopo desta passada).

## Problema encontrado e corrigido

- Clientes, 360 px: nome muito longo ("Eduarda Maria da Conceição Albuquerque de Vasconcelos...") alargava a coluna da grade, cortava o nome e empurrava o selo de status para fora da tela. Correção: `grid-cols-[minmax(0,1fr)]` na linha e `min-w-0` no nome (`apps/web/src/app/customers/customer-row.tsx`); o nome agora é truncado com reticências e o selo fica visível.

## Observações (não corrigidas)

- "Tempo até a primeira resposta: Só 0 conversas até agora." soa estranho com zero; poderia dizer "Nenhuma conversa respondida ainda".
- O estado de erro só aparece depois de cerca de 10 s (novas tentativas automáticas); até lá a tela mostra "Carregando…".
- Não foi verificado em dispositivo físico nem com leitor de tela; "carregando" foi simulado com atraso de rede, não com conexão lenta real.
