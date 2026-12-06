# Piloto da Secagem: lista para o professor

O site só publica o que entra no `main`. Enquanto o ramo `claude/choupo-simulator-new-session-s494v2` não for integrado, abre o piloto no portátil com `bin/runGui` nesse ramo; o endereço base é então http://127.0.0.1:5173/ e cada caminho abaixo vem a seguir a ele.
Depois de integrado, está no site em https://www.choupo.org/app/.
(escreve um X na caixa se estiver bem; uma linha se não estiver)

- [ ] 1. `?workspace=methods`: o cartão da Secagem abre o primeiro capítulo, e a porta "Começar do princípio" abre o mesmo. Manténs a porta?
- [ ] 2. `?workspace=methods&tool=which-towel-dries-first`, com 1280 e 390 px de largura: nada do motor aparece antes das duas previsões; o texto de abertura não dá números.
- [ ] 3. Mesmo capítulo: as duas curvas chegam, e o "Disseste / o motor mostra" está certo nas duas previsões.
- [ ] 4. Mesmo capítulo: ao mexer no cursor, as duas curvas recalculam; a tabela da decisão não muda e diz porquê.
- [ ] 5. Mesmo capítulo: o Y aparece pela primeira vez em "O que o ar levou", e a conta confere à mão.
- [ ] 6. Uma resposta errada de propósito: dá uma pista sobre um sítio da página, não mostra a resposta, deixa tentar outra vez; à segunda falha mostra-a.
- [ ] 7. A decisão: primeiro a sala certa, depois a justificação. Obriga-te a citar os números?
- [ ] 8. `tool=psychro`, `tool=drying`, `tool=dryer-selection`, `tool=why-did-it-not-dry`: cada um começa com uma previsão, o texto de abertura não dá números, e os cinco têm o mesmo ritmo.
- [ ] 9. Em qualquer página da Secagem abre "what the origins mean" (por cima da página): os quatro significados não mudaram. Uma página de outro tema (`tool=merkel`) está igual a antes.
- [ ] 10. A Secagem antiga, `https://www.choupo.org/v2612/app/?workspace=methods&tool=psychro`: é a página de que te lembras?

Os quatro endereços antigos (psychro, drying, dryer-selection, why-did-it-not-dry) abrem todos em `/v2612/app/?workspace=methods&tool=...`.

Notas:
