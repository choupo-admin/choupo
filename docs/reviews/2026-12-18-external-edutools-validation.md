# Choupo · Validação técnica dos 144 EduTools

**18 de dezembro de 2026** · [Catálogo](https://www.choupo.org/edutools/) · [Código consultado, revisão 94776f5](https://github.com/choupo-admin/choupo/tree/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods)

## Parecer

**Usaria os EduTools nas aulas. Antes de os recomendar para preparação autónoma de exame, corrigiria primeiro as respostas assinaladas como certas que um aluno bem preparado pode refutar.** O exemplo mais direto está em Entropia. A opção premiada tem dimensões de energia e a pergunta pede entropia. Em Gibbs, a conta da energia da mistura está bem feita, mas a frase final pode prever o sentido oposto ao da transferência espontânea.

A maior parte das correções cabe no enunciado, na interpretação do resultado ou na forma como o resultado é apresentado. **Não encontrei fundamento para atribuir estas falhas ao núcleo termodinâmico C++.** Os resultados de dimensionamento e as declarações de validade dos modelos requerem verificações próprias.

| Prioridade | Casos | Decisão |
|---|---:|---|
| A · Conclusão ou resposta com contraexemplo | 11 | Corrigir antes de avaliar um aluno sobre a matéria indicada. |
| B · Interpretação, hipótese em falta ou associação de dados | 5 | Reproduzir com o ensaio indicado e corrigir antes da próxima demonstração dessa secção. |
| C · Precisão da linguagem | 7 | Rever na mesma passagem pelos textos e pelas opções. |

Os 23 pontos abrangem **25 capítulos distintos**. A última secção contém os **144 registos**, incluindo os capítulos sem reparo específico neste ensaio. A contagem refere-se a pontos de intervenção, não a 23 modelos errados. O ficheiro CSV complementar identifica as 746 chaves e assinala 20 perguntas para revisão. Há outros reparos em problemas desenvolvidos, texto, gráficos e apresentação de resultados.

## O que foi efetivamente verificado

| Camada | Trabalho realizado | Limite da conclusão |
|---|---|---|
| Publicação | Reabri as 144 entradas no Chrome. Examinei texto, tabelas, exemplos e resultados. Repeti leituras em que ainda apareciam cálculos provisórios. | Cada página abriu. Houve duas interrupções do navegador durante aberturas em paralelo, recuperadas. Nem todos os cálculos secundários foram acompanhados até ao fim, em particular em *Sour water*. |
| Contas e conceitos | Fiz uma verificação explícita por capítulo e testes adicionais nos pontos discutidos abaixo. Confrontei resultados da página, cálculos do motor no navegador, casos gravados e hipóteses identificadas no material. | A matriz distingue 112 comparações com um valor, 7 comparações entre expressões e 25 cálculos derivados ou contraexemplos. São controlos de coerência com diferentes alcances. |
| Problemas | Abri 85 soluções desenvolvidas em 23 capítulos e examinei resultados ou argumentos de cada uma. | As demonstrações analisadas passo a passo são as identificadas no relatório. Não há uma segunda resolução completa dos 85 problemas. |
| Escolha múltipla | Em 120 capítulos, extraí 746 perguntas dos ficheiros de apresentação e lição. Verifiquei opções, índice correto e presença de justificação. Fiz uma triagem das respostas assinaladas e examinei em detalhe as suspeitas. | O controlo estrutural cobre as 746. Não validei semanticamente todas as alternativas, todas as interpolações nem todas as interações. A coluna de vidro não tem um destes dois formatos. |
| Código e proveniência | Comparei o catálogo com 144 componentes de página, 143 ficheiros de lição e os componentes adicionais da bancada de UF. Cada ligação «código» aponta para uma revisão fixa. | A versão publicada não expôs uma prova de identidade binária com esta revisão. Não compilei o C++, não repeti nativamente os casos gravados nem executei a bateria de integração. |

Os ensaios interativos de refluxo e de troca de coluna foram documentados na primeira passagem de 18 de dezembro e são aqui retomados com o confronto do código. A segunda passagem cobriu o catálogo inteiro. Não voltei a temporizar a troca de coluna. A vista 3D não foi avaliada. As contas independentes abaixo testam identidades, consequências e limites. Não substituí o Choupo por um simulador paralelo.

**Leitura do resultado.** A cobertura do catálogo é integral. A validade científica de cada domínio de operação permanece uma questão separada. Em particular, nenhuma linha sobre segurança, materiais, custos, patentes ou boas práticas de fabrico constitui aprovação de projeto, conformidade ou parecer profissional.

## A · Correções prioritárias

### A1 · Fecho de balanços e diagnóstico de avarias

[Tanque, problema 3](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/ProcessFormulationTool.tsx#L334) · [Diagnóstico do caudal](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/faultDiagnosisLesson.ts#L289) · [Permutador](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/faultDiagnosisLesson.ts#L304) · [Data reconciliation, and how Bayes helps](https://www.choupo.org/app/?workspace=methods&tool=data-reconciliation)

O tanque recebe 80 e 40 kmol/h com frações de A de 0,25 e 0,70. A saída declarada é 120 kmol/h a 0,45. O total fecha. Entram 48 e saem 54 kmol/h de A. O resíduo de B é o simétrico do de A, pelo que há **uma só equação independente sobre as composições**.

| Única análise que se altera, admitindo caudais exatos | Fração de A que fecha os balanços |
|---|---:|
| Saída | (80 × 0,25 + 40 × 0,70)/120 = **0,400** |
| Entrada 1 | (120 × 0,45 − 40 × 0,70)/80 = **0,325** |
| Entrada 2 | (120 × 0,45 − 80 × 0,25)/40 = **0,850** |

A solução acusa a saída. Aceitaria as três reparações ou declararia exatas as duas análises de entrada. O fecho total também não demonstra a exatidão dos caudais.

**Há uma segunda armadilha no próprio capítulo de Diagnóstico.** A pergunta do nível constante rejeita a hipótese de fuga porque o nível mudaria. Tomem-se caudais mássicos de entrada 10, saída medida 9 e fuga 1 kg/s. A acumulação vale 10 − 9 − 1 = 0, com ambos os instrumentos certos. A própria condição usada para excluir a fuga é satisfeita. Para acusar o conjunto dos medidores é preciso excluir outras correntes, fixar a relação nível–inventário e conhecer o regime. Na pergunta do permutador, uma descida de U com fecho energético é compatível com incrustação. Alterações dos coeficientes de filme também a explicam. Pediria comparação à mesma carga e nas mesmas condições hidráulicas.

**Teste de aceitação.** Submeter as três soluções do tanque e a solução com fuga. A página deve identificar qual hipótese adicional exclui cada uma. Esta sequência liga Balanços, Diagnóstico e Reconciliação sem criar uma nova aula.

### A2 · Entropia, três perguntas consecutivas

[Turbina](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/WhatIsEntropyTool.tsx#L519) · [Blocos](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/WhatIsEntropyTool.tsx#L537) · [Integral](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/WhatIsEntropyTool.tsx#L550) · [MIT, Second Law Concepts](https://ocw.mit.edu/courses/10-40-chemical-engineering-thermodynamics-fall-2003/aea59133e5a4de8675700ec04eef57fc_suppnotes_ch04.pdf#page=4)

A quarta pergunta manda integrar o calor de um caminho reversível. **Falta o fator 1/T na opção correta.** A dica já contém parte da ideia. Para um sistema fechado entre dois estados de equilíbrio,

$$
\Delta S=\int_1^2\frac{\delta Q_{\mathrm{rev}}}{T}.
$$

Uma transferência isotérmica reversível de 1 kJ a 300 K dá 3,333 J/K. A integral da opção atual dá 1000 J. A correção em inglês pode ser tão curta como *Integrate δQᵣₑᵥ/T along any reversible path between the same two equilibrium states, with T in kelvin.*

- Na turbina adiabática estacionária com uma entrada e uma saída, $s_2-s_1=\dot S_{gen}/\dot m\geq0$. A opção deve admitir igualdade, incluindo uma turbina reversível que produz trabalho.
- Nos blocos, localizar toda a geração no contacto exige blocos internamente isotérmicos e resistência térmica concentrada na interface. Com contacto perfeito e gradientes internos há produção volumétrica $k\lvert\nabla T\rvert^2/T^2$. Explicitar o modelo concentrado.

**Teste de aceitação.** Usar o caso isotérmico, a turbina isentrópica e a condução com resistência de contacto nula. A correção deve estar na opção que o aluno seleciona, além da explicação posterior.

### A3 · O potencial químico de uma única fase não decide o sentido da transferência

[Gibbs, problema 1](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/GibbsChemicalPotentialTool.tsx#L244) · [Gibbs energy and chemical potential](https://www.choupo.org/app/?workspace=methods&tool=gibbs-chemical-potential) · [UCLA, termodinâmica química](https://www.chem.ucla.edu/dept/Faculty/dxn/teaching_resources/110A_DN.pdf#page=74)

A expressão de Euler dá $G=2(-1200)+3(-800)=-4800$ J. Acrescentar 0,01 mol do segundo componente a T e P constantes dá, **em primeira ordem**, −8 J para a mistura. A solução conclui que a mistura captaria espontaneamente a espécie. Falta a origem da matéria.

Para uma transferência infinitesimal da fonte para a mistura, à mesma T e P, $dG_{conjunto}=(\mu_{mistura}-\mu_{fonte})\,dn$. Com os mesmos dados da mistura, a escolha da fonte inverte a resposta.

| μ da fonte, J/mol | Variação da mistura, J | Variação da fonte, J | Variação conjunta, J |
|---:|---:|---:|---:|
| −1000 | −8 | +10 | **+2** |
| −800 | −8 | +8 | **0** |
| −600 | −8 | +6 | **−2** |

O problema 3 já usa corretamente a diferença entre −2500 e −2300 J/mol e encontra −20 J para 0,1 mol. Reutilizaria o raciocínio. **Teste adicional** — somar a mesma constante aos dois potenciais. A previsão do sentido tem de se manter, ainda que mude o sinal de ambos.

### A4 · Solubilidade do sulfato de cálcio quando muda o sólido estável

[Eletrólitos e temperatura, problema 2](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/ElectrolyteTemperatureTool.tsx#L124) · [USGS, PHREEQC, exemplo 2](https://pubs.usgs.gov/tm/06/a43/pdf/tm6-A43.pdf#page=321)

| T, °C | Sólido deixado pelo cálculo | Quantidade dissolvida, mol/kg |
|---:|---|---:|
| 25 | Gesso | 0,01505 |
| 50 | Gesso | 0,01445 |
| 60 | Anidrite | 0,01281 |
| 100 | Anidrite | 0,00460 |
| 120 | Anidrite | 0,00273 |

O quociente impresso de cerca de 0,182 é compatível com as casas disponíveis. A solução deduz da descida da solubilidade que $K_{sp}$ diminuiu e que a dissolução é exotérmica. Há dois saltos nesse argumento.

1. Gesso e anidrite correspondem a reações diferentes. Escrevendo explicitamente a água na reação do gesso, os produtos de atividades são $a_{Ca^{2+}}a_{SO_4^{2-}}a_w^2$ e $a_{Ca^{2+}}a_{SO_4^{2-}}$, respetivamente, para sólidos puros.
2. A molalidade analítica inclui a especiação. Manter fixos os parâmetros de interação não fixa as atividades quando muda a composição. A relação $d\ln K/dT=\Delta_r H^\circ/(RT^2)$ aplica-se à constante de **uma reação definida** a pressão constante.

**Correção.** Usar 25–120 °C para discutir a mudança de fase sólida. Para inferir um sinal médio, apresentar o próprio K da anidrite, por exemplo a 60 e 100 °C, e calcular a inclinação de ln K em função de 1/T. O resultado físico sugerido pelo texto pode ser verdadeiro. O quociente apresentado não o demonstra.

### A5 · Dispersão entre métodos e incerteza

[Eletrólitos, solução](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/ElectrolyteSideBySideTool.tsx#L92) · [Introdução](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/electrolyteSideBySideLesson.ts#L44) · [Custo da instalação](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/plantCostLesson.ts#L301) · [VIM, entrada 2.26](https://jcgm.bipm.org/vim/en/2.26.html)

Para NaCl a 2,5 mol/kg e 70 °C, os dois modelos dão 0,6888 e 0,6458. A diferença é 0,0430. O ponto médio é 0,6673. A desigualdade triangular permite afirmar, para qualquer valor verdadeiro t na mesma convenção,

$$
\max(\lvert a-t\rvert,\lvert b-t\rvert)\geq \frac{\lvert a-b\rvert}{2}=0{,}0215.
$$

Pelo menos uma previsão tem erro absoluto igual ou superior a 0,0215. Se t for o ponto médio, o erro desse ponto é zero. A dispersão também pode ser pequena perante um erro sistemático comum. Retirar a designação de limite inferior da incerteza. Manter a consequência útil de engenharia, a diferença entre recuperações de 44,728% e 44,646%, que vale **0,082 pontos percentuais**.

A mesma confusão reaparece em custos. Para 9, 11 e 15 M€, a razão máximo/mínimo é 1,67. Mostrar as três bases de cálculo e chamar ao quociente dispersão entre estimativas. Uma banda de erro exigiria informação adicional, por exemplo desvios face a custos realizados de projetos comparáveis.

### A6 · Abaixo do refluxo mínimo não há uma coluna com a separação pedida

[McCabe–Thiele, contagem](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/McCabeTool.tsx#L473) · [Explicação](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/mccabeLesson.ts#L491) · [Ponchon–Savarit, resumo](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/PonchonSavaritTool.tsx#L184) · [NPTEL, destilação](https://archive.nptel.ac.in/content/storage2/courses/103103035/module5/lec5.pdf#page=4)

**Benzeno/tolueno.** A 1,01325 bar, NRTL, vapor ideal, q = 1, composição de alimentação 0,50, destilado 0,95 e fundo 0,05, selecionar R = 0,10. O mínimo apresentado é 1,107. Na alimentação, a tabela dá $y^*=0{,}7135$. A reta de retificação dá $(0{,}10×0{,}50+0{,}95)/1{,}10=0{,}9091$. A diferença de 0,1956 exclui o contacto indicado nesse ponto para o refluxo escolhido. A construção limite pertence a outro R.

**Etanol/água.** A 101 325 Pa, alimentação líquida saturada, destilado 0,80, alimentação 0,30 e fundo 0,02, os mínimos indicados são 0,856 e 0,848. Registei os seguintes resultados.

| R | Contagem apresentada | Interpretação |
|---:|---|---|
| 2,00 | 9, alimentação no 7.º | Os dois métodos concordam neste caso. |
| 1,90 | 10, alimentação no 8.º | A diminuição do refluxo exige mais um andar. |
| 0,30 | 18 passos com aviso de interrupção | Ambos os mínimos são superiores. Retirar a contagem do campo de dimensionamento. |

**Regra comum.** Abaixo do mínimo, escrever *Specified separation infeasible at this reflux ratio*. No mínimo, dentro da resolução do método, indicar a aproximação assintótica ao pinch. Acima, publicar N se a construção atingiu o fundo pedido e as restantes condições de viabilidade se verificam. Se a construção se interromper sem diagnóstico conclusivo, guardar os passos e indicar o motivo. Testar também uma especificação atravessando um azeótropo, cuja impossibilidade tem outra origem.

### A7 · Três iterações de Wegstein não provam que a aplicação seja uma contração

[Rede de colunas, pergunta de reciclagem](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/columnNetworkLesson.ts#L614) · [Wegstein acceleration (closing a recycle)](https://www.choupo.org/app/?workspace=methods&tool=wegstein)

A chave afirma contração a partir da inicialização. A justificação é mais prudente e salienta que o próprio ponto inicial pode satisfazer o fecho. A aplicação $g(x)=2x-1$ deixa $x=1$ fixo e duplica qualquer perturbação. Para ilustrar uma chegada em três aplicações, use-se ainda a função contínua linear por troços que liga os pontos (0, 0), (¼, ½), (1, 0), (2, 1) e (3, 2). A trajetória 3 → 2 → 1 → 0 chega ao ponto fixo e a inclinação à sua direita vale 2. O facto de uma trajetória atingir a solução não certifica o comportamento de trajetórias vizinhas. A aceleração também muda a iteração observada.

**Substituição.** *The accelerated recycle iteration met the specified convergence test from this initial guess. Check the original balance residuals, product specifications and sensitivity to the initial guess separately.* Exigir prova de contração só quando o texto quiser invocar esse resultado matemático.

### A8 · Adsorção descontínua, resistência interna e difusividade

[Modelo com controlo no filme](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/batchAdsorptionLesson.ts#L607) · [University of Illinois, transporte no filme e na partícula](https://iwrc.illinois.edu/wp-content/uploads/2019/11/ThackerEtAl._1981.pdf#page=26)

A opção marcada diz que o modelo põe a difusão interna a zero. A explicação admite a partícula uniformemente carregada. Para uma partícula de raio fixo, a escala temporal interna é da ordem de $R_p^2/D_{ef}$. Fazer $D_{ef}$ tender para zero impede a rápida uniformização interna. O que se despreza é **a resistência à transferência no interior**. A redação inequívoca é *The liquid film controls the rate. Intraparticle transport is assumed fast enough for uniform loading.*

### A9 · O ótimo da diafiltração pode ficar fora dos dois ótimos extremos

[Filtração em descontínuo, limites](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/batchMembraneLesson.ts#L641) · [Ultrafiltration bench: PEG and salt on a plate-and-frame module](https://www.choupo.org/app/?workspace=methods&tool=uf-virtual-lab)

Considere-se massa de produto M totalmente retida, concentração C constante durante uma lavagem, área A e N diavolumes fixados. Com $u=n/N$, $c=C/C_0$ e $J_0>0$,

$$
t(C)=\frac{MN}{AC}\int_0^1\frac{du}{J(C,u)},\qquad
J(c,u)=\frac{J_0}{1+b(u)c^2},\qquad
b(u)=\frac{1-u}{4}+\frac{u}{9}+6u(1-u).
$$

O fluxo é positivo e decresce com c. Os máximos de cJ nos tampões extremos ocorrem em c = 2 e c = 3. A média de b é $1/8+1/18+1=85/72$. O tempo é proporcional a $1/c+(85/72)c$. Tem o mínimo em $\sqrt{72/85}=0{,}920$, **abaixo de ambos**. Este exemplo foi construído para testar a afirmação geral e não representa uma medição de PEG.

Conservar a menor concentração dos extremos como regra empírica identificada. Para obter uma garantia, bastaria mostrar que, em todas as composições intermédias, CJ cresce abaixo do menor ótimo e decresce acima do maior, mantendo-se as hipóteses da integral. Uma medição intermédia pode revelar a quebra da regra. Por si só não a demonstra ao longo de toda a trajetória.

### A10 · A humidade em g/m³ não se conserva por aquecimento isobárico

[Diagnóstico, secção 4](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/faultDiagnosisLesson.ts#L109) · [Resposta sobre os sensores](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/faultDiagnosisLesson.ts#L269) · [Psychrometrics](https://www.choupo.org/app/?workspace=methods&tool=psychro) · [ASHRAE, Psychrometrics](https://handbook.ashrae.org/Handbooks/F25/SI/F25_Ch01/F25_Ch01_si.aspx)

Os sensores dão 18,4 °C e 68%, 22,3 °C e 52%, equivalentes a 10,70 e 10,27 g/m³ no capítulo. A fórmula da densidade do vapor está correta. A designação de grandeza conservada confunde massa com massa por volume. Para uma parcela de ar ideal que aquece a pressão constante sem troca de água, a composição e a pressão parcial mantêm-se, o volume aumenta e a densidade do vapor diminui.

$$
\rho_{v,2}=10{,}70\frac{291{,}55}{295{,}45}=10{,}56\ \mathrm{g/m^3}.
$$

O aquecimento explica cerca de 0,14 dos 0,43 g/m³ de diferença. Sobram cerca de 0,29 g/m³. Atribuir o resto a um sensor exigiria incertezas, pressão, simultaneidade e garantia de se comparar o mesmo ar. Para comparar os locais, usar $Y=0{,}62198\,p_v/(P-p_v)$ em kg de água por kg de ar seco ou reduzir as duas densidades ao mesmo estado. A comparação posterior de 52% e 67% **à mesma temperatura** continua informativa.

### A11 · Estabilidade de RK4 e erro de interpolação em química rígida

[Definição de z](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/stiffChemistryLesson.ts#L339) · [Limite de Gershgorin](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/stiffChemistryLesson.ts#L477) · [Passo de RK4](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/stiffChemistryLesson.ts#L566) · [Hermite](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/stiffChemistryLesson.ts#L614)

O próprio capítulo calcula o limite no eixo real negativo perto de 2,785. Depois chama limite inferior ao passo obtido **arredondando a constante para cima**, para 2,8. Considere-se o sistema escalar $y'=-y$, para o qual a norma de linha é exata e vale 1. Com h = 2,8,

$$
R(-2{,}8)=1-2{,}8+2{,}8^2/2-2{,}8^3/6+2{,}8^4/24=1{,}0224.
$$

A solução verdadeira decai e o passo numérico amplifica. Esta falha pode ser reproduzida sem qualquer mecanismo químico. Uma estimativa de módulo dos valores próprios também não fornece o seu argumento. Para modos complexos, o critério é testar $\lvert R(h\lambda)\rvert\leq1$ na região de estabilidade pertinente.

**Correção.** Para um modo real negativo, adotar $z=-h\lambda\geq0$, usar $R(-z)$ e $1/(1+z)$ para Euler implícito. Reservar 2,8 para apresentação aproximada. Calcular com a constante determinada na própria página ou usar 2,785 com uma margem. Na pergunta que só fornece o módulo, especificar valor próprio real negativo. A resposta de aproximadamente 7 ns mantém-se nesse caso.

**Hermite.** A expressão $z^4/384$ é uma estimativa do termo dominante do erro relativo a meio passo. Para $y=e^{-t}$ de 0 a 1 com derivadas exatas nos extremos, o interpolante em 1/2 é $3/8+5/(8e)$. O erro relativo em módulo é 0,002648, contra 0,002604 para a estimativa. Preservar a aproximação já usada na fórmula e pedir explicitamente uma estimativa na pergunta. Isto não demonstra erro dos integradores do motor.

## B · Interpretação e apresentação

### B1 · O caso da coluna muda antes dos números

[Seleção de caso e resultado](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/GlassColumnTool.tsx#L94) · [The glass column: a distillation column seen from inside](https://www.choupo.org/app/?workspace=methods&tool=glass-column)

Na primeira passagem em 2D, a coluna piloto tinha 10 andares e 16,49 kW, a industrial 15 e 1328,32 kW. Ao trocar rapidamente, observei o nome novo com os valores anteriores nos dois sentidos. O componente lê a seleção e o resultado por caminhos distintos. Esta observação identifica uma condição a testar e não localiza, por si só, a linha causadora.

**Teste.** Atrasar a segunda resposta e alternar piloto → industrial → piloto. Em cada atualização visível, verificar conjuntamente identificador da execução, título, potência, geometria e número de andares. Enquanto os novos dados não chegarem, manter o conjunto anterior identificado ou indicar cálculo em curso. Confirmar também se o revaporizador é contado uma única vez no desenho e na legenda e se a escala das setas distingue zero de arredondamento.

### B2 · Uma parcela crescente e outra decrescente não garantem mínimo interior

[Custo anual da coluna](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/columnDesignLesson.ts#L679)

O aumento do capital e a redução das utilidades explicam o compromisso. Por exemplo, para $N\geq1$, as parcelas $2N$ e $1/N$ têm justamente esses sentidos e a soma é estritamente crescente. Para o caso discreto do capítulo, mostrar $C(N)-C(N-1)$ e $C(N+1)-C(N)$ no candidato. A mudança de sinal demonstra um mínimo local. Comparar todos os N viáveis enumerados para identificar o menor custo da grelha e assinalar se fica na fronteira.

### B3 · Aumentar A é uma condição necessária para ultrapassar 60% neste exemplo

[Kremser, segunda pergunta](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/kremserLesson.ts#L428) · [University at Buffalo, método do fator de absorção](https://wwwcourses.sens.buffalo.edu/ce407/notes/ce407_notes_Lecture03.pdf#page=2)

A solução anuncia que aumentar o solvente, baixar T ou subir P faz a absorção exceder 0,6. Mesmo admitindo que a alteração aumenta A, com um único andar ideal e solvente puro a fração absorvida é $A/(1+A)$. Passar de A = 0,6 a A = 0,7 eleva a fração de 0,375 a 0,412. Com A = 1 sobe para 0,5. Para exceder 0,6 num andar é preciso **A > 1,5**.

A justificação da própria página fala do limite para muitos andares. Perguntar *Which change raises the limiting recovery as the number of stages tends to infinity?* ou fixar N e pedir o valor de A necessário. Se se mantiverem T e P nas alternativas, explicitar como se altera a inclinação da relação de equilíbrio.

### B4 · Bancada de UF, rejeição de sal e tempo de lavagem

[Limites](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/ufBenchLesson.ts#L210) · [Tabela](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/experiments/UfBench.tsx#L255) · [Problema 2](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/experiments/UfBench.tsx#L608) · [Problemas 7 e 8](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/experiments/UfPlant.tsx#L346)

**Rejeição.** Nos nove pontos observados, a rejeição aparente varia aproximadamente de 0,0168% a 0,269%, com média indicada de 0,118%. A amplitude é pequena em valor absoluto, 0,2522 pontos percentuais, embora o máximo seja cerca de 16 vezes o mínimo. A solução do problema 2 reconhece pequenas diferenças. A secção de limites, porém, declara o mesmo valor em todos os pontos. O coeficiente de passagem declarado e a rejeição observada $1-C_p/C_b$ precisam de colunas distintas e de definições claras para as concentrações na parede e no seio do líquido.

O efeito na lavagem é pequeno nestes dados. Para rejeição constante, $N=\ln(C_i/C_f)/(1-R_s)$. Mantendo a razão de concentrações, a variação relativa de N entre os dois extremos é $(1-0{,}000168)/(1-0{,}00269)-1\simeq0{,}253\%$. Esta é uma boa razão de engenharia para aproximar a rejeição pela média. Afirmar que ela é igual em todos os pontos retira ao aluno essa comparação.

**Condutividade.** A calibração em água sem PEG é uma explicação plausível para as rejeições negativas dos relatórios. Para a distinguir de outras causas, verificar a resposta em padrões de sal com as concentrações de PEG de cada matriz, à mesma temperatura, e confrontar o balanço de sal com uma determinação independente. Preservar a diferença entre uma hipótese do modelo de passagem e uma conclusão experimental.

**Tempo.** O problema 7 dá 5,136 h para concentração e 2,864 h para lavagem. A corrida gravada a 5,072 m² dá 5,135 + 2,879 = 8,014 h. A diferença entre o cálculo de apoio e o motor é explicada no texto. O problema 8 justifica o crescimento da área com N dizendo que a lavagem é a etapa mais longa. No caso de base é a mais curta. Mesmo quando se torna a mais longa, a causalidade é outra.

A $C_D$ fixo, com massa retida M, fluxo J fixo durante a lavagem e tempo disponível $t_b$, o contributo da lavagem para a área requerida é $MN/(C_D J t_b)$. Cada diavolume acrescenta tempo à mesma área, independentemente da duração da concentração. Para separar os dois efeitos pedidos no problema 8, usar a própria tabela. Se $C_1$ e $C_2$ forem os ótimos a $N_1$ e $N_2$, a alteração de área é

$$
[A(N_2,C_1)-A(N_1,C_1)]+[A(N_2,C_2)-A(N_2,C_1)].
$$

O primeiro termo mantém a concentração de transição. O segundo mede o efeito de a reotimizar e deve ser não positivo se $C_1$ continuar admissível e o ótimo for global. Esta decomposição responde quantitativamente ao enunciado.

### B5 · Duração de uma excursão e grelha de amostragem

[Painéis do operador](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/operatorPanelsLesson.ts#L248)

Com amostras a 0, 50 e 100 s, uma excursão entre 5 e 15 s é invisível. Outra entre 45 e 55 s é registada aos 50 s. Ambas duram 10 s. Alterar a afirmação de perda certa para *An excursion shorter than 50 s can be missed, depending on its timing.* Distinguir ainda o instante de passagem calculado pelo motor do instante em que o painel o apresenta.

## C · Alterações curtas a fazer no texto

| Ref. | Local | Redação ou condição a introduzir |
|---|---|---|
| C1 | [Fases em contacto, problema 3](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/PhasesInContactTool.tsx#L262) | Com ΣKᵢxᵢ = 0,82, chamar aos termos composições de ensaio. As pressões calculadas somam 0,82 P. Não existe ali um vapor de equilíbrio à pressão P com essas frações. Conservar o teste da soma sem normalizar. |
| C2 | [Entalpia de reação](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/reactionEnthalpyLesson.ts#L353) | A passagem de quatro moles gasosas a duas sugere o sinal, mas são os Cₚ que o decidem. Para N₂ + 3 H₂ → 2 NH₃, mostrar ΔCₚ = 2 Cₚ,NH₃ − Cₚ,N₂ − 3 Cₚ,H₂ e a integral entre as temperaturas. |
| C3 | [Prandtl e Reynolds](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/dimensionlessGroupsLesson.ts#L374) | Da definição de Pr elevado segue ν ≫ α. Comparar espessuras só após especificar o escoamento e onde começam o aquecimento e a camada hidrodinâmica. Para Re igual limitar a resposta à razão inércia/viscosidade, ou explicitar geometria, rugosidade relativa e condições de entrada comparáveis. |
| C4 | [Fluidização](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/fluidisedBedsLesson.ts#L382) | Usar o peso aparente dos sólidos por área, com a impulsão descontada, excluindo a perda do distribuidor. Se desprezar a impulsão em gás, dizê-lo. O corpo da aula já menciona esta parcela. |
| C5 | [Divulgação e novidade](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/ipStrategyLesson.ts#L1244) | Definir uma divulgação pública anterior à data relevante que permita ao especialista realizar a matéria reivindicada e que revele os seus elementos. A mera publicação de uma ideia vaga não chega para concluir sobre qualquer reivindicação posterior. Ver [EPO, G-IV, 2](https://www.epo.org/en/legal/guidelines-epc/2026/g_iv_2.html). |
| C6 | [Mínimos quadrados](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/leastSquaresLesson.ts#L588) | O estimador dos parâmetros é o argumento que minimiza a soma dos quadrados. A soma é o critério. A justificação já faz esta distinção para erros normais independentes com variância comum. |
| C7 | [Heurísticas de projeto](https://github.com/choupo-admin/choupo/blob/94776f59c78624e770c27c20b2a7b453109676b4/gui/src/ui/methods/rulesOfThumbLesson.ts#L222) | Com 9 de 144 alternativas, o limiar s/c é 0,9375. Na igualdade não há poupança. Pedir o limiar de indiferença ou o supremo, pois a desigualdade de poupança é estrita. |

## Quatro decisões que manteria

- [Equilibrium composition maps and the temperature approach](https://www.choupo.org/app/?workspace=methods&tool=equilibrium-landscapes) — a descida da fração de amoníaco no gás a 300 K pode enganar quem procura o efeito da pressão na síntese. A explicação sobre condensação merece ficar junto da curva. Mostrar a quantidade total nas fases seria mais esclarecedor do que alterar a curva.
- [Sources of property data (selection, licence, provenance)](https://www.choupo.org/app/?workspace=methods&tool=property-data-sources) — o quociente entre médias e a média dos erros relativos não têm de coincidir. É útil que a página confronte as duas definições com os mesmos dados.
- [Fitting and testing a binary pair: from a request to a decision](https://www.choupo.org/app/?workspace=methods&tool=sentence-to-decision) — conservar a isóbara reservada e os limites do ajuste ao lado da declaração de validação. Uma prova a 101,32 kPa não cobre por si as pressões intermédias.
- [Optimisation of a flowsheet](https://www.choupo.org/app/?workspace=methods&tool=optimizers) — manter a discrepância do MT1 visível. O resultado de 36 andares ativos e custo 36,314 difere dos 30 e 30,646 da referência. Antes de culpar o algoritmo, comparar função objetivo, variáveis discretas, definição de andar ativo, viabilidade e tolerâncias. Uma execução terminada não estabelece a reprodução do ótimo.

## Ordem de execução que recomendo

1. **Corrigir as chaves e as soluções com efeito na classificação.** Começar por Entropia, Gibbs, o tanque, a fuga, o filme externo e Kremser. Ler a opção correta isoladamente, sem a explicação que só aparece depois de responder.
2. **Separar estados e resultados.** Corrigir a troca de coluna e adotar os mesmos estados de viabilidade em McCabe–Thiele e Ponchon–Savarit. Guardar os passos de uma construção interrompida num campo separado do resultado de dimensionamento.
3. **Testar os casos limite nas verificações já existentes.** Usar o limite reversível, a mudança comum do zero de μ, a troca do sólido, o degrau a 2,8, o pulso deslocado e a lavagem com fluxo deprimido no meio. Cada ensaio deve falhar na versão antiga pela razão enunciada e passar depois da correção. Não é preciso criar uma bateria autónoma por capítulo.
4. **Reservar a palavra “validado” para uma afirmação delimitada.** Arquivar, para os modelos que a usam, a grandeza, o domínio, a versão do motor, o caso, os dados independentes e a tolerância definida antes de ver o resultado. Para uma gravação, repetir no C++ correspondente e comparar com o valor efetivamente publicado, incluindo unidades e estado de fase.

## Matriz de verificação dos 144 capítulos

A numeração desta matriz começa em 1 e segue o catálogo observado. Cada identificador abre a aula. **Q/S** indica quantas perguntas de escolha múltipla e quantas soluções desenvolvidas foram localizadas. A referência A, B ou C assinala uma intervenção no capítulo, ainda que a conta selecionada esteja correta. Um travessão significa apenas que não há reparo específico registado.

Na coluna de controlo, cada expressão foi avaliada com os números indicados. O ponto é o separador decimal das expressões, `**` corresponde a potência, log é o logaritmo natural e π representa a constante circular. **Valor** identifica um valor apresentado ou arredondado do material, **par** uma segunda conta com os dados e **derivado** uma consequência ou caso de ensaio sem alvo explícito na página. As casas adicionais servem para conferir a conta, sem implicar maior precisão das medições.

### Caso, balanços e fundamentos

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 1 · [case-assembly](https://www.choupo.org/app/?workspace=methods&tool=case-assembly) | 7/0 | `250/3600` → **0,06944444**<br>valor 0,0694 | kmol/s a partir de kmol/h. A seleção de 0,0694 foi aceite na interface. | — |
| 2 · [run-log](https://www.choupo.org/app/?workspace=methods&tool=run-log) | 5/0 | `0.5-(-.0375806)/(-.187920)` → **0,3000181**<br>valor 0,30001863 | Primeiro passo de Newton. A diferença inferior a 10⁻⁶ é compatível com g e g′ impressos. | — |
| 3 · [process-formulation](https://www.choupo.org/app/?workspace=methods&tool=process-formulation) | 0/3 | `(150*.2+50*.6)/200` → **0,3**<br>valor 0,3 | Fração de A no problema 1. No problema 3 há três reparações possíveis. | A1 |
| 4 · [thermodynamic-system](https://www.choupo.org/app/?workspace=methods&tool=thermodynamic-system) | 0/4 | `.8*(3302.8-2336.4)` → **773,12**<br>valor 773,13 | kJ/kg de trabalho útil da turbina. A diferença de entropias é +0,5453 kJ/(kg K). | — |
| 5 · [what-is-temperature](https://www.choupo.org/app/?workspace=methods&tool=what-is-temperature) | 4/0 | `80-49.875` → **30,125**<br>valor 30,125 | °C no equilíbrio. O lado frio sobe 0,125 K. As duas trocas de calor têm módulo 52,12. | — |
| 6 · [thermometer-trust](https://www.choupo.org/app/?workspace=methods&tool=thermometer-trust) | 4/0 | `302.9146-273.15` → **29,7646**<br>valor 29,76 | °C no ponto do gálio. A conversão preserva a precisão disponível antes da apresentação. | — |
| 7 · [what-is-entropy](https://www.choupo.org/app/?workspace=methods&tool=what-is-entropy) | 4/0 | `-.1335+.1542` → **0,0207**<br>valor 0,0206 | kJ/K. O resíduo de 0,0001 cabe no arredondamento dos termos. Rever três perguntas. | A2 |
| 8 · [thermo-experiments](https://www.choupo.org/app/?workspace=methods&tool=thermo-experiments) | 0/2 | `8354.9-3367.7` → **4987,2**<br>valor 4987,2 | J/mol líquidos. A descarga de calor dá 6962,4/280 ≈ 18,001 + 6,8648 J/(mol K). | — |
| 9 · [gibbs-chemical-potential](https://www.choupo.org/app/?workspace=methods&tool=gibbs-chemical-potential) | 0/3 | `2*(-1200)+3*(-800)` → **-4800**<br>valor -4800 | J para o binário. O sinal de μ₂ isolado não decide a transferência. | A3 |
| 10 · [pure-fluid-states](https://www.choupo.org/app/?workspace=methods&tool=pure-fluid-states) | 0/3 | `(.05-.0011)/(.1-.0011)` → **0,4944388**<br>valor 0,4944 | Título mássico pela regra da alavanca aplicada ao volume específico. | — |
| 11 · [rankine-cycle](https://www.choupo.org/app/?workspace=methods&tool=rankine-cycle) | 0/4 | `(19.435-.18177)/57.602` → **0,3342459**<br>valor 0,3342 | Rendimento do Rankine. A diferença entre os calores é 19,253 nas mesmas unidades. | — |

### Equilíbrio e modelos de propriedades

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 12 · [two-roots](https://www.choupo.org/app/?workspace=methods&tool=two-roots) | 6/0 | `.09658/.04356` → **2,217172**<br>par `1.809/.81574` → 2,217618 | v/Z em L/mol nas raízes extremas. A raiz intermédia dá 0,2557/0,11530. | — |
| 13 · [pcsaft-theory](https://www.choupo.org/app/?workspace=methods&tool=pcsaft-theory) | 7/0 | `132.65/.005351` → **24789,76**<br>par `19.54/.0007882` → 24790,66 | v/Z nas unidades molares do quadro. Compatibilidade de Z e v, sem reconstituir o potencial residual. | — |
| 14 · [phases-in-contact](https://www.choupo.org/app/?workspace=methods&tool=phases-in-contact) | 0/3 | `.50+.32` → **0,82**<br>valor 0,82 | Soma dos Kᵢxᵢ. Abaixo da bolha, os dois termos são valores de ensaio. | C1 |
| 15 · [how-many-phases](https://www.choupo.org/app/?workspace=methods&tool=how-many-phases) | 10/0 | `.5*(1-.5)` → **0,25** · derivado | Máximo real para y entre 0,4 e 0,6. A inclusão intervalar [0,16, 0,36] é conservadora. | — |
| 16 · [sle-pair](https://www.choupo.org/app/?workspace=methods&tool=sle-pair) | 7/0 | `exp(-18050/8.314*(1/298.15-1/396.08))` → **0,1652354**<br>valor 0,165 | Fração molar ideal de ácido benzoico a 298,15 K, desprezando ΔCₚ. | — |
| 17 · [mixture-equilibrium](https://www.choupo.org/app/?workspace=methods&tool=mixture-equilibrium) | 0/4 | `.4*60*exp(.8*.6**2)+.6*40*exp(.8*.4**2)` → **59,28745**<br>valor 59,3 | Pressão de bolha de Margules. A primeira parcela dividida pela soma dá y₁ ≈ 0,540. | — |
| 18 · [four-ways-mixture](https://www.choupo.org/app/?workspace=methods&tool=four-ways-mixture) | 7/0 | `(1-.598)/(3.33-.598)*(1+.446*(3.33-1))` → **0,300055**<br>par `(1-.581)/(11.5-.581)*(1+.649*(11.5-1))` → 0,2998695 | Fração global de etanol recuperada do flash NRTL e do PC-SAFT. Ambos remetem para z ≈ 0,30. | — |
| 19 · [local-composition](https://www.choupo.org/app/?workspace=methods&tool=local-composition) | 5/0 | `exp(-.02667+.18560)` → **1,172256**<br>valor 1,17226 | γ da soma dos dois contributos para ln γ. Somar os γ daria outro resultado. | — |
| 20 · [unifac-theory](https://www.choupo.org/app/?workspace=methods&tool=unifac-theory) | 4/0 | `.6744+.9011+1` → **2,5755**<br>valor 2,5755 | R do etanol. O somatório de Q dos grupos também fecha em 2,588. | — |
| 21 · [cosmo-sac-theory](https://www.choupo.org/app/?workspace=methods&tool=cosmo-sac-theory) | 7/0 | `1-.0729-.1255` → **0,8016** · derivado | Fração restante da superfície do etanol. A área total indicada pelo perfil é 87,386, contra 42,926 para a água. | — |
| 22 · [solvent-mixture](https://www.choupo.org/app/?workspace=methods&tool=solvent-mixture) | 8/0 | `4.724/7.1592` → **0,6598503**<br>valor 0,660 | RED de Hansen. Interior da esfera, sem determinar a concentração de saturação. | — |
| 23 · [database-to-parameters](https://www.choupo.org/app/?workspace=methods&tool=database-to-parameters) | 5/0 | `103.58615288/350` → **0,2959604** · derivado | τᵢⱼ de controlo a 350 K, com a = 0. No sentido inverso usa-se 112,54970592/350. Não trocar os índices. | — |
| 24 · [fitted-model-limits](https://www.choupo.org/app/?workspace=methods&tool=fitted-model-limits) | 5/0 | `341.15-298.15` → **43** · derivado | K abaixo da fronteira dos dados. Extrapolação térmica mesmo mantendo o sistema binário. | — |
| 25 · [standard-state](https://www.choupo.org/app/?workspace=methods&tool=standard-state) | 6/0 | `20.64+1.69-1.29` → **21,04** · derivado | kJ/mol para o incremento a 1000 bar, combinando o termo de referência com a diferença dos desvios de entalpia. | — |

### Reação, eletrólitos e exergia

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 26 · [reaction-enthalpy](https://www.choupo.org/app/?workspace=methods&tool=reaction-enthalpy) | 4/0 | `-99.76/2` → **-49,88**<br>valor -49,88 | kJ/mol de NH₃ a 500 K. O efeito de T exige os Cₚ das espécies. | C2 |
| 27 · [equilibrium-landscapes](https://www.choupo.org/app/?workspace=methods&tool=equilibrium-landscapes) | 5/0 | `.9788-.1136` → **0,8652** · derivado | Queda da fração de NH₃ no gás entre 10 e 100 bar a 300 K. Conferir a fase líquida antes de inferir conversão. | — |
| 28 · [declared-pathways](https://www.choupo.org/app/?workspace=methods&tool=declared-pathways) | 5/0 | `.2193+0+.0031+.1435+.0688+.5653` → **1**<br>valor 1 | Soma das frações sem metanação. O fecho por si só é insensível à seleção de espécies. | — |
| 29 · [element-potential](https://www.choupo.org/app/?workspace=methods&tool=element-potential) | 7/0 | `.23485/.49926` → **0,4703962** · derivado | Fração do resíduo inicial que resta. O passo indicado de 0,015625 corresponde a 1/64. | — |
| 30 · [claus-gibbs](https://www.choupo.org/app/?workspace=methods&tool=claus-gibbs) | 6/0 | `90/3*1.5*79/21` → **169,2857**<br>valor 169,286 | Azoto do ar na base usada. O oxigénio necessário para oxidar um terço da alimentação é 45. | — |
| 31 · [syngas](https://www.choupo.org/app/?workspace=methods&tool=syngas) | 4/0 | `(3+1-1)/(0+1)` → **3**<br>valor 3 | Módulo do gás de síntese no limite de conversão completa de CO por shift. A transformação soma ξ a H₂ e CO₂ e tira ξ a CO. | — |
| 32 · [bjerrum](https://www.choupo.org/app/?workspace=methods&tool=bjerrum) | 4/0 | `6.341-6.352` → **-0,011**<br>valor -0,011 | Deslocamento em pH do cruzamento das espécies relativamente ao pK indicado. | — |
| 33 · [electrolyte-models](https://www.choupo.org/app/?workspace=methods&tool=electrolyte-models) | 8/0 | `10**(-.51*(sqrt(.5)/(1+sqrt(.5))-.15))` → **0,7332483**<br>valor 0,7332 | Davies para ião monovalente. O desvio relativo face a 0,681 é cerca de +7,7%. | — |
| 34 · [electrolyte-engineering](https://www.choupo.org/app/?workspace=methods&tool=electrolyte-engineering) | 0/2 | `100*(1.0053/1.0761-1)` → **-6,579314**<br>valor -6,6 | % de desvio com 1,0761 no denominador. A mudança da referência altera a percentagem. | — |
| 35 · [electrolyte-parameter-sets](https://www.choupo.org/app/?workspace=methods&tool=electrolyte-parameter-sets) | 0/2 | `(.0834-.0551)/(.0834-.0516)` → **0,8899371**<br>valor 0,89 | Fração do ganho total reproduzida pela alteração intermédia dos parâmetros. | — |
| 36 · [electrolyte-temperature](https://www.choupo.org/app/?workspace=methods&tool=electrolyte-temperature) | 0/2 | `.00273/.01505` → **0,1813953**<br>valor 0,182 | Razão das solubilidades. O arredondamento permite a diferença. O sólido muda entre os extremos. | A4 |
| 37 · [electrolyte-side-by-side](https://www.choupo.org/app/?workspace=methods&tool=electrolyte-side-by-side) | 0/2 | `(.6888-.6458)/2` → **0,0215**<br>valor 0,0215 | Semiamplitude das previsões. A diferença entre recuperações é 0,082 pontos percentuais. | A5 |
| 38 · [salt-mixing](https://www.choupo.org/app/?workspace=methods&tool=salt-mixing) | 8/0 | `log(1.02901943/1.02901941)` → **1,943598e-8**<br>valor 2,3e-8 | Diferença logarítmica para o sódio. A precisão impressa limita a comparação nesta escala. | — |
| 39 · [sour-water](https://www.choupo.org/app/?workspace=methods&tool=sour-water) | 4/0 | `.0078625/(.0078625+.289)` → **0,02648533** · derivado | Parcela de H₂S molecular no par apresentado. Não inclui outras formas. A execução secundária ficou parcialmente observada. | — |
| 40 · [what-is-exergy](https://www.choupo.org/app/?workspace=methods&tool=what-is-exergy) | 5/0 | `100*(1-300/350)` → **14,28571**<br>valor 14,29 | kJ de exergia do calor a 350 K. O mesmo calor a 600 K vale 50 kJ. | — |

### Transporte, reatores e cinética

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 41 · [dimensionless-groups](https://www.choupo.org/app/?workspace=methods&tool=dimensionless-groups) | 5/0 | `7-4` → **3**<br>valor 3 | Grupos de Buckingham para sete grandezas e posto quatro. Pr não basta para concluir sobre a espessura das camadas. | C3 |
| 42 · [correlation-simplicity](https://www.choupo.org/app/?workspace=methods&tool=correlation-simplicity) | 7/0 | `64/100` → **0,64**<br>valor 0,64 | Fator de Darcy laminar. A Re = 1000 resulta 0,064, quatro vezes o de Fanning. | — |
| 43 · [fast-and-slow](https://www.choupo.org/app/?workspace=methods&tool=fast-and-slow) | 6/0 | `.006226/.006400` → **0,9728125**<br>valor 0,9727 | Razão entre os dois valores. O défice relativo ao segundo é 2,72%. | — |
| 44 · [reactor-balances](https://www.choupo.org/app/?workspace=methods&tool=reactor-balances) | 0/4 | `log(10)/.012` → **191,8821**<br>valor 191,9 | s até 90% para cinética de primeira ordem. Atingir 99% duplica o tempo. | — |
| 45 · [how-do-we-know-k](https://www.choupo.org/app/?workspace=methods&tool=how-do-we-know-k) | 5/0 | `1.567e5/1.203e-7` → **1302577000000**<br>valor 1,303e12 | cm³/(mol s) obtidos da constante aparente dividida pela concentração em excesso. | — |
| 46 · [levenspiel](https://www.choupo.org/app/?workspace=methods&tool=levenspiel) | 5/0 | `.1389*.036` → **0,0050004**<br>valor 0,005 | m³ pelo produto caudal × tempo. A área da construção tem dimensão de volume. | — |
| 47 · [reactor-ladder](https://www.choupo.org/app/?workspace=methods&tool=reactor-ladder) | 5/0 | `(1-.9)/2` → **0,05**<br>valor 0,05 | Fração de cada reagente no shift equimolar. Os produtos têm 0,45 cada. | — |
| 48 · [approach-to-equilibrium](https://www.choupo.org/app/?workspace=methods&tool=approach-to-equilibrium) | 5/0 | `.182410-.164092` → **0,018318**<br>valor 0,018318 | Variação em módulo do CO. O CO₂ varia em sentido oposto pela estequiometria. | — |
| 49 · [limiting-reactant](https://www.choupo.org/app/?workspace=methods&tool=limiting-reactant) | 5/0 | `1/(.336+.002*(1-.336))` → **2,964474**<br>valor 2,96 | Fator de circulação com purga. A fração removida por passagem é 0,337328. | — |
| 50 · [vanheerden](https://www.choupo.org/app/?workspace=methods&tool=vanheerden) | 4/0 | `.0044774-.0055755` → **-0,0010981**<br>valor -0,0010981 | kW/K de remoção menos geração na raiz intermédia, 302,61 K. Sinal desestabilizador no balanço térmico escalar. | — |
| 51 · [thiele](https://www.choupo.org/app/?workspace=methods&tool=thiele) | 5/0 | `3.0483/3` → **1,0161**<br>valor 1,0161 | Módulo de Thiele ao trocar o raio de uma esfera pelo comprimento V/S. | — |
| 52 · [methane-assembly](https://www.choupo.org/app/?workspace=methods&tool=methane-assembly) | 7/0 | `145/70` → **2,071429** · derivado | Razão dos atrasos de ignição no ponto de 1239 K e 263,6 atm. A média de 1,19 não representa este ponto. | — |

### Hidráulica e energia

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 53 · [flow-in-a-line](https://www.choupo.org/app/?workspace=methods&tool=flow-in-a-line) | 0/3 | `900*(1.2/3600)/(.25*π*.04**2)*.04/.12` → **79,57747**<br>valor 79,6 | Re do líquido viscoso. A velocidade é 0,2653 m/s e 64/Re ≈ 0,804. | — |
| 54 · [pump-system](https://www.choupo.org/app/?workspace=methods&tool=pump-system) | 4/0 | `3543*.7321` → **2593,83**<br>par `2187*1.187` → 2595,969 | Produto de caudal molar por diferença de pressão, quase constante para o mesmo líquido. Comparação relativa de potência. | — |
| 55 · [gas-line](https://www.choupo.org/app/?workspace=methods&tool=gas-line) | 6/0 | `.0206/4` → **0,00515**<br>valor 0,005149 | Queda de pressão relativa. O arredondamento da queda absoluta explica o último algarismo. | — |
| 56 · [laval-nozzle](https://www.choupo.org/app/?workspace=methods&tool=laval-nozzle) | 0/5 | `(2/2.4)**3.5` → **0,5282818** · derivado | Razão crítica com γ arredondado a 1,4. Os 0,5286 do problema usam o γ do ar a 320 K. A distinção está indicada. | — |
| 57 · [control-valve](https://www.choupo.org/app/?workspace=methods&tool=control-valve) | 5/0 | `.90-.357-.196` → **0,347**<br>valor 0,35 | Pressão que fica para a válvula. Fecho dentro da resolução de 0,01. | — |
| 58 · [letdown](https://www.choupo.org/app/?workspace=methods&tool=letdown) | 6/0 | `662.8/14.13` → **46,90729**<br>valor 46,89 | Fator de expansão volumétrica no estrangulamento. Não equivale à razão de pressões. | — |
| 59 · [compression](https://www.choupo.org/app/?workspace=methods&tool=compression) | 5/0 | `3*427.31` → **1281,93**<br>valor 1281,9 | Potência total de três secções. Comparar com 1740,5 para uma secção na mesma base de eficiência. | — |
| 60 · [compressor-choice](https://www.choupo.org/app/?workspace=methods&tool=compressor-choice) | 6/0 | `11279/.028316846592/60` → **6638,569**<br>valor 6639 | ft³/min de aspiração a partir de m³/h, mantendo o mesmo estado do gás. | — |
| 61 · [heat-between-two-streams](https://www.choupo.org/app/?workspace=methods&tool=heat-between-two-streams) | 0/4 | `1/(1/4000+.0006/16+1/800+.0002)` → **575,5396**<br>valor 575,5 | W/(m² K) ao somar as resistências dos filmes, da parede e da sujidade. | — |
| 62 · [entu](https://www.choupo.org/app/?workspace=methods&tool=entu) | 7/0 | `93.79/.7454` → **125,8251**<br>par `67.77/.5386` → 125,8262 | Potência térmica máxima recuperada de dois pares Q/ε. A configuração muda a efetividade. | — |
| 63 · [merkel](https://www.choupo.org/app/?workspace=methods&tool=merkel) | 4/0 | `25.06-13.37` → **11,69**<br>valor 11,69 | K de diferença entre as duas temperaturas usadas na construção de Merkel. | — |

### Destilação e contacto de fases

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 64 · [column-system](https://www.choupo.org/app/?workspace=methods&tool=column-system) | 0/5 | `200*(.4-.05)/.90` → **77,77778**<br>valor 77,8 | Caudal de destilado pelos balanços total e de componente, na base do enunciado. | — |
| 65 · [flash-operating-line](https://www.choupo.org/app/?workspace=methods&tool=flash-operating-line) | 5/0 | `.7*.335+.3*.552` → **0,4001**<br>valor 0,4 | Composição global pela regra da alavanca no flash. | — |
| 66 · [glass-column](https://www.choupo.org/app/?workspace=methods&tool=glass-column) | 0/0 | `.6755/.4563` → **1,480386**<br>valor 1,480 | K local da coluna. A troca entre casos pode deixar números do caso anterior no ecrã. | B1 |
| 67 · [mccabe](https://www.choupo.org/app/?workspace=methods&tool=mccabe) | 5/0 | `(.1*.5+.95)/1.1` → **0,9090909** · derivado | Ordenada da reta escolhida, acima de 0,7135. Falha a legenda de contacto. | A6 |
| 68 · [ponchon-savarit](https://www.choupo.org/app/?workspace=methods&tool=ponchon-savarit) | 5/0 | `.3/.856` → **0,3504673** · derivado | Razão de refluxo para o mínimo indicado. A contagem de 18 passos não dimensiona uma coluna. | A6 |
| 69 · [fug](https://www.choupo.org/app/?workspace=methods&tool=fug) | 5/0 | `1.294*1.10` → **1,4234**<br>valor 1,424 | Refluxo de ensaio 10% acima do mínimo pelo método abreviado. | — |
| 70 · [column-design](https://www.choupo.org/app/?workspace=methods&tool=column-design) | 6/0 | `100*(1-8.9558/16.347)` → **45,21441** · derivado | % de redução do refluxo de 11 para 12 andares. Comparar o custo total nos andares vizinhos. | B2 |
| 71 · [feed-stage](https://www.choupo.org/app/?workspace=methods&tool=feed-stage) | 5/0 | `100*(2479.6/962.6-1)` → **157,594**<br>valor 157,6 | % de aumento do consumo indicado, com alimentação no andar 2 em vez do 10. | — |
| 72 · [rayleigh](https://www.choupo.org/app/?workspace=methods&tool=rayleigh) | 4/0 | `log(10)` → **2,302585**<br>valor 2,3032 | Integral de Rayleigh para razão 10. Desvio da área numérica de cerca de 0,027%. | — |
| 73 · [equilibrium-or-rate-based](https://www.choupo.org/app/?workspace=methods&tool=equilibrium-or-rate-based) | 6/0 | `687/163` → **4,214724** · derivado | Fator de variação da impureza. A segunda comparação dá apenas 9,87/8,21 ≈ 1,20. | — |
| 74 · [residue-curves](https://www.choupo.org/app/?workspace=methods&tool=residue-curves) | 7/0 | `.332*.902` → **0,299464**<br>par `.700*.429` → 0,3003 | As duas parcelas restituem a fração global de 0,30, dentro do arredondamento. | — |
| 75 · [column-network](https://www.choupo.org/app/?workspace=methods&tool=column-network) | 7/0 | `84.50*(1+1.5)` → **211,25**<br>valor 211,25 | Caudal interno na base indicada. A convergência da reciclagem não demonstra contração. | A7 |
| 76 · [phase-contact](https://www.choupo.org/app/?workspace=methods&tool=phase-contact) | 0/4 | `2.5/952.5` → **0,002624672**<br>valor 0,002625 | Fração à saída após absorção de 47,5 das 50 unidades de soluto. O total gasoso também diminui. | — |
| 77 · [kremser](https://www.choupo.org/app/?workspace=methods&tool=kremser) | 4/0 | `.7/1.7` → **0,4117647** · derivado | Fração absorvida num andar com solvente puro. Aumentar A de 0,6 para 0,7 é insuficiente. | B3 |
| 78 · [transfer-unit](https://www.choupo.org/app/?workspace=methods&tool=transfer-unit) | 4/0 | `.60*log(1/1.4)/(1/1.4-1)` → **0,7065917**<br>valor 0,707 | m de HETP. A altura resultante de 6,51 unidades de transferência é 3,91 m. | — |
| 79 · [one-flux-many-units](https://www.choupo.org/app/?workspace=methods&tool=one-flux-many-units) | 5/0 | `2.252/75.42` → **0,02985945**<br>valor 0,02985 | Razão das grandezas apresentadas na mudança de base da força motriz. Conservar as unidades de Henry. | — |
| 80 · [hunter-nash](https://www.choupo.org/app/?workspace=methods&tool=hunter-nash) | 6/0 | `.0421/.0797` → **0,5282309**<br>valor 0,528 | Razão de composições na construção de extração. Testa um ponto da linha de conjugação. | — |

### Adsorção, secagem e membranas

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 81 · [adsorption-operation](https://www.choupo.org/app/?workspace=methods&tool=adsorption-operation) | 0/4 | `2*(.5-.05)/(30*.05)` → **0,6**<br>valor 0,6 | Massa de adsorvente no balanço à concentração final, na base do exercício. | — |
| 82 · [adsorption-isotherms](https://www.choupo.org/app/?workspace=methods&tool=adsorption-isotherms) | 5/0 | `1.786*2/(.1478+2)` → **1,663097**<br>valor 1,663 | Carga de equilíbrio de Langmuir no ponto de concentração 2, abaixo da capacidade limite. | — |
| 83 · [batch-adsorption](https://www.choupo.org/app/?workspace=methods&tool=batch-adsorption) | 4/0 | `100*(50-17.46)/20` → **162,7**<br>valor 162,7 | Carga pelo balanço no tanque. A resistência interna desprezável pressupõe uniformização rápida. | A8 |
| 84 · [breakthrough](https://www.choupo.org/app/?workspace=methods&tool=breakthrough) | 6/0 | `50*(1-2934/3041)` → **1,75929**<br>valor 1,75 | cm de leito não utilizado. As marcas de tempo estão impressas ao segundo. | — |
| 85 · [glass-adsorber](https://www.choupo.org/app/?workspace=methods&tool=glass-adsorber) | 0/3 | `500*(2791-2581)/3041` → **34,52812**<br>valor 34,5 | mm de frente estimados com velocidade estequiométrica. A segunda razão 381/28,5 vale 13,37. | — |
| 86 · [lub-scaleup](https://www.choupo.org/app/?workspace=methods&tool=lub-scaleup) | 6/0 | `.5*10000/3041+.0175` → **1,661696**<br>valor 1,66 | m para o serviço de 10 000 s mantendo a velocidade e o comprimento não utilizado. | — |
| 87 · [chromatography](https://www.choupo.org/app/?workspace=methods&tool=chromatography) | 5/0 | `78.369/53.579` → **1,462681** · derivado | Razão de tempos de retenção CO₂/CH₄. A resolução requer também as larguras dos picos. | — |
| 88 · [adsorbent-selection](https://www.choupo.org/app/?workspace=methods&tool=adsorbent-selection) | 7/0 | `3.952-.05403` → **3,89797**<br>valor 3,898 | mol/kg de capacidade útil entre os dois estados de carga. | — |
| 89 · [drying-balance](https://www.choupo.org/app/?workspace=methods&tool=drying-balance) | 0/4 | `1200-1200*(1-.35)/(1-.04)` → **387,5**<br>valor 387,5 | Água removida na base de alimentação. Os 780 de sólido seco dão 812,5 de produto. | — |
| 90 · [psychro](https://www.choupo.org/app/?workspace=methods&tool=psychro) | 4/0 | `.02721/.01332` → **2,042793** · derivado | Fator de aumento da humidade específica ao passar de 50 para 100% a 30 °C. Na saturação as temperaturas coincidem. | — |
| 91 · [which-towel-dries-first](https://www.choupo.org/app/?workspace=methods&tool=which-towel-dries-first) | 5/0 | `.114-.0104` → **0,1036**<br>valor 0,104 | Diferença de humidades por massa de gás seco, com a precisão da figura. | — |
| 92 · [drying](https://www.choupo.org/app/?workspace=methods&tool=drying) | 7/0 | `100*(414-412.1)/412.1` → **0,4610531** · derivado | % de desvio entre tempos ao reduzir o passo de 0,5 para 0,25. Duas malhas não dão uma ordem assintótica. | — |
| 93 · [dryer-selection](https://www.choupo.org/app/?workspace=methods&tool=dryer-selection) | 7/0 | `.15/.12` → **1,25** · derivado | Razão das humidades críticas declaradas para atomização e tabuleiros. O expoente unitário é uma hipótese. | — |
| 94 · [why-did-it-not-dry](https://www.choupo.org/app/?workspace=methods&tool=why-did-it-not-dry) | 5/0 | `.1543-.001165` → **0,153135** · derivado | Margem positiva de humidade na comparação com a superfície a atividade unitária. A capacidade do ar condiciona o ensaio. | — |
| 95 · [membrane-separation](https://www.choupo.org/app/?workspace=methods&tool=membrane-separation) | 0/4 | `(2000-.75*40)/.25` → **7880**<br>valor 7880 | mg/L no concentrado por balanço de soluto, com recuperação de 75%. | — |
| 96 · [uf-virtual-lab](https://www.choupo.org/app/?workspace=methods&tool=uf-virtual-lab) | 0/11 | `5.136+2.864` → **8**<br>valor 8 | h pelas duas operações do exemplo. Na corrida gravada, 5,135 + 2,879 = 8,014 h. Rever rejeição e justificação da área. | B4 |
| 97 · [batch-membrane](https://www.choupo.org/app/?workspace=methods&tool=batch-membrane) | 5/0 | `1-exp(-.01*(log(20)+7))` → **0,09512397**<br>valor 0,0951 | Fração perdida com passagem constante. O ótimo entre tampões exige uma hipótese adicional. | A9 |
| 98 · [fluidised-beds](https://www.choupo.org/app/?workspace=methods&tool=fluidised-beds) | 5/0 | `100*(1-.0476/.2)*exp(-4.8)` → **0,6271067**<br>valor 0,627 | % de gás na estimativa apresentada. A velocidade é 4,20 vezes a de fluidização mínima. | C4 |
| 99 · [filter-press-cycle](https://www.choupo.org/app/?workspace=methods&tool=filter-press-cycle) | 7/0 | `3*(16+19*3)` → **219**<br>valor 219 | s para 3 m³, substituindo na reta t/V = 16 + 19 V. O segundo termo do tempo cresce com V². | — |

### Projeto e economia

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 100 · [route-screening](https://www.choupo.org/app/?workspace=methods&tool=route-screening) | 7/0 | `100*32/(44+6)` → **64**<br>valor 64 | % de matéria em metanol na base estequiométrica. A água coproduzida leva a massa restante. | — |
| 101 · [utilities-heat-quality](https://www.choupo.org/app/?workspace=methods&tool=utilities-heat-quality) | 5/0 | `176/(500-400)` → **1,76** · derivado | kJ/(kg K) de capacidade calorífica média implícita do sal entre retorno e ida. | — |
| 102 · [pinch-composite](https://www.choupo.org/app/?workspace=methods&tool=pinch-composite) | 4/0 | `108+380` → **488**<br>valor 488 | Balanço de recuperação do lado frio. Do lado quente, 40 + 380 = 420, preservando a diferença de 68. | — |
| 103 · [calculated-to-bought](https://www.choupo.org/app/?workspace=methods&tool=calculated-to-bought) | 7/0 | `42.40*1.1` → **46,64**<br>valor 46,64 | m² com margem. A área instalada, 46,70 m², supera o mínimo em 0,06 m². | — |
| 104 · [materials](https://www.choupo.org/app/?workspace=methods&tool=materials) | 14/0 | `2*1000/(140-.6*2)+3` → **17,40922**<br>valor 17,4 | mm pela expressão didática. Manter explícitas as hipóteses relativas à tensão e à junta. Sem aprovação de projeto. | — |
| 105 · [plant-layout](https://www.choupo.org/app/?workspace=methods&tool=plant-layout) | 6/0 | `4-(3+1)/2` → **2**<br>valor 2 | m livres entre faces. Remover os dois semicomprimentos da distância entre centros. | — |
| 106 · [gmp-layout](https://www.choupo.org/app/?workspace=methods&tool=gmp-layout) | 7/0 | `80*6` → **480**<br>valor 480 | m³ no armazém. O volume geométrico não determina o diferencial de pressão. | — |
| 107 · [campaign-plan](https://www.choupo.org/app/?workspace=methods&tool=campaign-plan) | 7/0 | `4/7` → **0,5714286**<br>valor 0,57 | Utilização do secador num ciclo limitado pelo tanque de 7 h. | — |
| 108 · [front-end-loading](https://www.choupo.org/app/?workspace=methods&tool=front-end-loading) | 11/0 | `150/70` → **2,142857**<br>valor 2,14 | Razão limite entre estimativas para as bandas de custo consideradas se tocarem. | — |
| 109 · [plant-cost](https://www.choupo.org/app/?workspace=methods&tool=plant-cost) | 7/0 | `3*3.1` → **9,3**<br>valor 9,3 | M€ pelo fator de custo. O quociente 15/9 mede a dispersão das três estimativas. | A5 |
| 110 · [plant-running-cost](https://www.choupo.org/app/?workspace=methods&tool=plant-running-cost) | 7/0 | `735091+1844490+1454638` → **4034219**<br>valor 4034218 | Total anual. Uma unidade de diferença é compatível com parcelas arredondadas. | — |
| 111 · [economics-errors](https://www.choupo.org/app/?workspace=methods&tool=economics-errors) | 7/0 | `6408247-4034218-453760-192247` → **1728022**<br>valor 1728021 | Saldo. A diferença de uma unidade é compatível com os arredondamentos das rubricas. | — |
| 112 · [site-process-price](https://www.choupo.org/app/?workspace=methods&tool=site-process-price) | 10/0 | `20/1.1*.8/1.08-.5` → **12,96801**<br>valor 12,968 | Preço na origem pela sequência de descontos e margens apresentada. | — |
| 113 · [demand-forecast](https://www.choupo.org/app/?workspace=methods&tool=demand-forecast) | 9/0 | `7.326*.0358` → **0,2622708**<br>valor 0,262 | Milhões de embalagens na quota de cenário. Precisão limitada pela quota impressa. | — |
| 114 · [patent-expiry](https://www.choupo.org/app/?workspace=methods&tool=patent-expiry) | 9/0 | `1-.39` → **0,61**<br>valor 0,61 | Preço residual relativo no primeiro cenário. Uma redução de 54% deixa 46%. Sem previsão autónoma de preços. | — |
| 115 · [ip-strategy](https://www.choupo.org/app/?workspace=methods&tool=ip-strategy) | 12/0 | `8*3.785411784/.09290304/24` → **13,58194**<br>valor 13,58 | L/(m² h) para 8 galões americanos por pé quadrado e dia. A pergunta sobre novidade precisa de hipóteses. | C5 |
| 116 · [sines-pta](https://www.choupo.org/app/?workspace=methods&tool=sines-pta) | 7/0 | `630*.14` → **88,2**<br>valor 88,2 | Milhões de USD no cenário. A diferença em euros de 63,7 − 25 = 38,7 M€ é uma conta separada. | — |

### Controlo, diagnóstico e segurança

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 117 · [loop-placement](https://www.choupo.org/app/?workspace=methods&tool=loop-placement) | 4/0 | `(328.889-327.739)/2` → **0,575**<br>valor 0,575 | Ganho por diferença centrada para uma variação de entrada total de duas unidades. | — |
| 118 · [column-control](https://www.choupo.org/app/?workspace=methods&tool=column-control) | 5/0 | `376.02-372.88` → **3,14**<br>valor 3,141 | K entre andares. O milésimo adicional requer as temperaturas sem arredondamento. | — |
| 119 · [bode](https://www.choupo.org/app/?workspace=methods&tool=bode) | 5/0 | `1/sqrt(2)` → **0,7071068**<br>valor 0,7071 | Módulo normalizado em ωτ = 1. O atraso adicional de π/1000 rad explica −45,18°. | — |
| 120 · [operator-panels](https://www.choupo.org/app/?workspace=methods&tool=operator-panels) | 4/0 | `25*41` → **1025**<br>valor 1025 | Valores da grelha. Uma amostra de 50 em 50 s pode detetar uma excursão mais breve. | B5 |
| 121 · [fault-diagnosis](https://www.choupo.org/app/?workspace=methods&tool=fault-diagnosis) | 6/0 | `10.70*(273.15+18.4)/(273.15+22.3)` → **10,55876** · derivado | g/m³ após aquecimento isobárico sem troca de água, contra 10,27 observados. Rever também a hipótese de fuga. | A1, A10 |
| 122 · [data-reconciliation](https://www.choupo.org/app/?workspace=methods&tool=data-reconciliation) | 6/0 | `(1+7-2)+(2-3)+(3-4-5)+(5-6-7)` → **-9**<br>par `1-4-6` → -9 | Teste da identidade com Fᵢ = i, sem impor fecho. A soma das quatro linhas elimina F₂, F₃, F₅ e F₇. A linha global é redundante. | — |
| 123 · [process-safety](https://www.choupo.org/app/?workspace=methods&tool=process-safety) | 5/0 | `380.6-339.7` → **40,9**<br>valor 40,9 | K de diferença no exemplo semicontínuo. Na batelada a 600 s, 376 − 375 = 1 K. | — |
| 124 · [overpressure](https://www.choupo.org/app/?workspace=methods&tool=overpressure) | 4/0 | `11.70*1.1+1.01325` → **13,88325**<br>valor 13,88 | bar absolutos sob as convenções do exemplo. O acréscimo incide sobre a pressão manométrica. | — |
| 125 · [pool-fire](https://www.choupo.org/app/?workspace=methods&tool=pool-fire) | 4/0 | `(676.23-38.06)/32.042` → **19,91667**<br>valor 19,917 | MJ/kg a partir de kJ/mol e g/mol. Verificação do termo energético, sem validar distâncias. | — |
| 126 · [stack-dispersion](https://www.choupo.org/app/?workspace=methods&tool=stack-dispersion) | 6/0 | `2*8.091` → **16,182**<br>valor 16,182 | µg/m³ com imagem especular na superfície na hipótese do capítulo. | — |
| 127 · [bund](https://www.choupo.org/app/?workspace=methods&tool=bund) | 6/0 | `30.25-7.136` → **23,114**<br>valor 23,114 | Volume disponível depois de descontar a ocupação considerada no exemplo. | — |

### Dados, métodos numéricos e referências

| N.º · Capítulo | Q/S | Controlo independente | Leitura e alcance | Ref. |
|---|---:|---|---|---|
| 128 · [property-origins](https://www.choupo.org/app/?workspace=methods&tool=property-origins) | 8/0 | `100*(322.1/329.2-1)` → **-2,156744**<br>valor -2,2 | % de desvio da estimativa tomando 329,2 como referência. | — |
| 129 · [property-data-sources](https://www.choupo.org/app/?workspace=methods&tool=property-data-sources) | 6/0 | `100*.1289/((359.79+353.89+352.04+351.40)/4)` → **0,03638365** · derivado | % pelo quociente das médias. O cálculo ponto a ponto publicado é ≈ 0,0362%. A distinção está explicada. | — |
| 130 · [property-trust](https://www.choupo.org/app/?workspace=methods&tool=property-trust) | 7/0 | `373.15-372.45` → **0,7**<br>valor 0,70 | K de incompatibilidade entre duas representações do ponto de ebulição normal. | — |
| 131 · [least-squares](https://www.choupo.org/app/?workspace=methods&tool=least-squares) | 12/0 | `.001*.7**3*2.5**2` → **0,00214375**<br>valor 0,00214 | Amortecimento após três passos aceites e dois rejeitados pela regra do exercício. | C6 |
| 132 · [sentence-to-decision](https://www.choupo.org/app/?workspace=methods&tool=sentence-to-decision) | 7/0 | `326.1/52` → **6,271154**<br>valor 6,27 | Estatística reduzida. A isóbara reservada de 101,32 kPa fica acima do máximo de ajuste de 95,3 kPa. | — |
| 133 · [linear-algebra-without-pain](https://www.choupo.org/app/?workspace=methods&tool=linear-algebra-without-pain) | 11/0 | `1.5-(1.5**2-2)/(2*1.5)` → **1,416667**<br>valor 1,4167 | Iteração de Newton para x² = 2 a partir de 1,5. O resíduo posterior ainda é positivo. | — |
| 134 · [stiff-chemistry](https://www.choupo.org/app/?workspace=methods&tool=stiff-chemistry) | 7/0 | `1-2.8+2.8**2/2-2.8**3/6+2.8**4/24` → **1,0224** · derivado | Fator de amplificação de RK4 para λ = −1 e h = 2,8. Excede a unidade. Os 3037 K coincidentes a 8 µs são outro teste. | A11 |
| 135 · [relaxation](https://www.choupo.org/app/?workspace=methods&tool=relaxation) | 7/0 | `1-.5+.5*(-1.5)` → **-0,25**<br>valor -0,25 | Ganho efetivo do erro. A anulação linear local dá ω = 0,4. | — |
| 136 · [wegstein](https://www.choupo.org/app/?workspace=methods&tool=wegstein) | 7/0 | `.85/(.85-1)` → **-5,666667**<br>valor -5,6667 | Parâmetro bruto de Wegstein. O valor aplicado após limitação é −1. | — |
| 137 · [tear-streams](https://www.choupo.org/app/?workspace=methods&tool=tear-streams) | 7/0 | `.4684+.1016` → **0,57**<br>valor 0,57 | Fecho do caudal na corrente de corte. O produto indicado é 0,0476. | — |
| 138 · [active-set-qp](https://www.choupo.org/app/?workspace=methods&tool=active-set-qp) | 9/0 | `(1/3)*2+1/3` → **1**<br>valor 1 | Segunda coordenada final. A primeira resulta de 1/3 − 1/3 = 0, com chegada ao vértice (0, 1). | — |
| 139 · [quasi-newton](https://www.choupo.org/app/?workspace=methods&tool=quasi-newton) | 7/0 | `2-8/7` → **0,8571429**<br>valor 0,8571 | Elemento da atualização de curvatura. A verificação é local a este passo. | — |
| 140 · [optimizers](https://www.choupo.org/app/?workspace=methods&tool=optimizers) | 13/0 | `36.314-30.646` → **5,668** · derivado | Diferença de custos no MT1. O caso encontra 36 andares ativos em vez de 30. A reprodução continua em aberto. | — |
| 141 · [interior-point](https://www.choupo.org/app/?workspace=methods&tool=interior-point) | 7/0 | `abs(97.5884089805-97.5875096)/97.5875096` → **0,000009216144**<br>valor 9,2e-6 | Erro relativo do valor objetivo. A proximidade do custo não garante viabilidade. | — |
| 142 · [rules-of-thumb](https://www.choupo.org/app/?workspace=methods&tool=rules-of-thumb) | 7/0 | `72*.05+6*2` → **15,6**<br>valor 15,6 | Custo de filtrar 72 hipóteses e simular seis. O custo de simular as 72 seria 144. | C7 |
| 143 · [tree-of-chemistry](https://www.choupo.org/app/?workspace=methods&tool=tree-of-chemistry) | 7/0 | `.482*24/28` → **0,4131429**<br>valor 0,413 | kg de C na corrente considerada. O fator 24/28 converte massa de etileno em massa de carbono. | — |
| 144 · [open-molecular-tools](https://www.choupo.org/app/?workspace=methods&tool=open-molecular-tools) | 11/0 | `144.804+43.724+.014` → **188,542**<br>valor 188,542 | J/(mol K) pela soma das contribuições de entropia apresentadas. | — |

## Índice de perguntas e rastreabilidade

O ficheiro complementar `Choupo_EduTools_Validacao_2026-12-18_Perguntas.csv` usa UTF-8 e ponto e vírgula como separador. A posição é a do código, de A a D, antes de qualquer reordenação na interface. Cada linha aponta para a chave da pergunta na revisão consultada. A coluna de intervenção remete para as secções deste parecer. Uma célula vazia nessa coluna deixa em aberto a validação semântica integral.

Das 746 perguntas, 6 têm duas alternativas, 54 têm três e 686 têm quatro. A chave encontra-se na primeira posição em 202 casos, na segunda em 297, na terceira em 154 e na quarta em 93. Estes totais permitem repetir a conferência da extração. O desequilíbrio das posições, por si só, não é uma medida da qualidade científica.

## Apêndice · Reprodução das contas críticas

Este bloco foi executado com Python 3 e usa apenas a biblioteca padrão. Os valores de entrada estão explícitos. Verifica as contas auxiliares e os contraexemplos, incluindo o arredondamento no problema dos sulfatos. Não lê ficheiros do simulador nem substitui um ensaio da interface ou uma execução do motor. A associação entre título e resultado em B1 exige observação da interface.

```python
from math import exp, isclose, sqrt

def igual(a, b):
    assert isclose(a, b, rel_tol=1e-10, abs_tol=1e-12), (a, b)

# A1. Cada hipótese fecha o balanço e a fuga deixa o inventário constante.
for x1, x2, x3 in [(.25, .70, .40), (.325, .70, .45), (.25, .85, .45)]:
    igual(80*x1 + 40*x2, 120*x3)
igual(10 - 9 - 1, 0)

# A2 e A3. Unidades de entropia e invariância ao zero dos potenciais.
igual(1000/300, 10/3)
for zero in (-5000, 0, 5000):
    for fonte, total in [(-1000, 2), (-800, 0), (-600, -2)]:
        igual(((-800 + zero) - (fonte + zero)) * .01, total)

# A4. Até a última casa publicada é possível, por arredondamento.
lo = .002725 / .015055
hi = .002735 / .015045
assert lo < .1815 < hi  # não permite inferir o sinal da entalpia

# A5. Ponto médio exato, com dispersão não nula.
a, b, t = .6888, .6458, .6673
igual((a+b)/2, t)
igual(max(abs(a-t), abs(b-t)), .0215)

# A6. A reta escolhida não toca a curva no ponto assinalado.
y = (.1*.5 + .95)/1.1
assert y - .7135 > .195
assert abs((.95-.7135)/(.7135-.5) - 1.107) < .001  # y de quatro casas
assert .30 < min(.856, .848)

# A7 e A8. Aderência ao ponto fixo e escala interna de difusão.
def g(x):
    return 2*x-1

igual(g(1), 1)
assert abs(g(1.01)-1) > .01
assert 1/(1e-12) > 1/(1e-9)  # tempo dividido pelo quadrado do raio

# A9. Quadratura de Simpson exata para b, um polinómio quadrático.
def coef(u):
    return (1-u)/4 + u/9 + 6*u*(1-u)

media = (coef(0) + 4*coef(.5) + coef(1))/6
igual(media, 85/72)
c = 1/sqrt(media)
assert c < min(1/sqrt(coef(0)), 1/sqrt(coef(1)))
assert 1/c + media*c < min(1/x + media*x for x in (2, 3))

# A10. O valor previsto difere do observado mesmo após a correção térmica.
rho = 10.70*291.55/295.45
assert 10.55 < rho < 10.57 and .28 < rho-10.27 < .30

# A11. O arredondamento troca a conclusão sobre estabilidade.
def rk4(h):
    return 1-h+h*h/2-h**3/6+h**4/24

assert abs(rk4(2.785)) < 1 < abs(rk4(2.8))
igual(rk4(2.8), 1.0224)
erro = abs((3/8 + 5/(8*exp(1)))/exp(-.5) - 1)
assert erro > 1/384

# B2 a B5. Monotonia, recuperação, lavagem e duração dos pulsos.
assert all(2*(n+1)+1/(n+1) > 2*n+1/n for n in range(1, 100))
assert .7/1.7 < .60
igual(1.5/2.5, .60)
assert 5.136 > 2.864
igual(5.136+2.864, 8)
assert .0025 < (1-.000168)/(1-.00269)-1 < .0026
def observado(inicio):
    return any(inicio < t < inicio+10 for t in (0, 50, 100))

assert not observado(5) and observado(45)
print("Controlos algébricos concluídos.")
```

