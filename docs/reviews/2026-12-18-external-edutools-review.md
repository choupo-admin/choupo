# EduTools do Choupo · Parecer técnico e editorial

**18 de dezembro de 2026** · [Catálogo publicado](https://www.choupo.org/edutools/) · Choupo-dev

## Decisão recomendada

**Manter a árvore curricular. Corrigir primeiro quatro conclusões técnicas e uma falha de apresentação dos resultados. Depois, tornar visíveis no catálogo as famílias que já funcionam dentro da aplicação.**

A melhoria mais importante desde a revisão anterior é a existência de capítulos que começam pelo sistema físico. Um aluno pode entrar em Secagem pela quantidade de água a remover, em Membranas pela divisão de uma alimentação em dois produtos e em Termodinâmica pela fronteira do sistema. Há agora um caminho de estudo que faz sentido mesmo para quem ainda não sabe o nome do método.

O problema que mais me preocupa aparece quando o cálculo está certo e a frase que se segue vai além do que ele permite concluir. O primeiro problema deste parecer é exemplar. **O Choupo ensina, em Diagnóstico, a razão pela qual a solução que dá em Balanços não é única.** Usaria estes dois capítulos na mesma aula.

| Ordem | Intervenção | Resultado verificável |
|---|---|---|
| 1 | Rever o problema do tanque, o refluxo mínimo, a comparação de modelos e a diafiltração | Cada conclusão explicita as hipóteses que a tornam válida. |
| 2 | Associar a cada resultado os dados e o caso que o produziram | Ao trocar de coluna, a potência da unidade industrial nunca aparece identificada como sendo a da piloto. |
| 3 | Corrigir as remissões desatualizadas e a pesquisa | Quem procura Rankine, UF ou uma secção conhecida chega ao texto certo. |
| 4 | Mostrar as famílias no catálogo e hierarquizar o índice interno | O utilizador distingue rapidamente um assunto de um exemplo ou exercício. |
| 5 | Completar primeiro a passagem dos balanços estacionários à dinâmica | Um só tanque liga formulação, acumulação, resposta temporal e Bode. |

Os pontos 1 a 3 podem avançar independentemente. Começaria por eles antes de aumentar o número de capítulos.

## 1. O que foi verificado

Abri as **144 ligações distintas** do catálogo no Chrome e recolhi os títulos, a estrutura de secções e os elementos de navegação de cada página. Fiz uma leitura mais pormenorizada dos casos discutidos abaixo. Interagi com controlos, abri soluções, segui hiperligações nos dois sentidos e comparei a pesquisa do catálogo com o comando *Find*.

| Indicador observado | Resultado |
|---|---:|
| Níveis *Introductory* / *Core* / *Advanced* | 18 / 95 / 31 |
| Páginas com subtítulos *Limits* e *References* | 144 |
| Páginas com pelo menos um título de secção de nível 4 contendo *problem* | 142 |
| Páginas com ligação ao guia teórico | 144 |
| Entradas de nível 4 e 5 por página, mediana | 19 |
| Menor e maior número dessas entradas | 8 e 52 |
| Cartões que indicam *engine* / *page* / *reference* / *assumption* | 131 / 141 / 70 / 127 |

As categorias de origem sobrepõem-se. *Engine* inclui execuções gravadas e cálculos efetuados no browser. As duas exceções à contagem de *problem* são a coluna de vidro e o capítulo de métodos quase-Newton, que inclui perguntas e uma experiência numérica. A contagem serve para avaliar a estrutura. Nada diz sobre a correção das soluções.

**Alcance.** A passagem pelas 144 páginas foi estrutural. Só esperei pela conclusão dos cálculos necessários aos ensaios detalhados. Não validei individualmente os 144 modelos, todas as soluções, os destinos dos PDF ou o código C++. Também não houve observação de alunos reais. O browser de ensaio ofereceu a vista 2D da coluna de vidro. Não avaliei a vista 3D nem a experiência num telemóvel. Os links apontam para a versão pública, que pode mudar. Não alterei o repositório.

## 2. Quatro correções técnicas

### 2.1. Um balanço que não fecha permite identificar o instrumento errado?

[Process formulation · problema 3](https://www.choupo.org/app/?workspace=methods&tool=process-formulation&step=problem-3-a-closure-that-fails-on-one-component) · [Fault detection and diagnosis](https://www.choupo.org/app/?workspace=methods&tool=fault-diagnosis) · [Data reconciliation](https://www.choupo.org/app/?workspace=methods&tool=data-reconciliation)

**O que reproduzi.** Abri a solução. O enunciado dá duas alimentações de 80 e 40 kmol/h, com frações molares de A de 0,25 e 0,70. A saída declarada é de 120 kmol/h com 0,45 de A. A solução calcula corretamente fechos de 100%, 112,5% e 91,7% para o total, A e B. Em seguida, atribui o erro à composição da saída e corrige-a para 0,40.

Entram 48 e saem 54 kmol/h de A. Admitindo os três caudais exatos e **uma única** composição errada, há três correções possíveis.

| Única medição corrigida | Cálculo | Valor que fecha ambos os componentes |
|---|---|---:|
| Composição da saída | (80 × 0,25 + 40 × 0,70) / 120 | 0,400 |
| Composição da alimentação 1 | (120 × 0,45 − 40 × 0,70) / 80 | 0,325 |
| Composição da alimentação 2 | (120 × 0,45 − 80 × 0,25) / 40 | 0,850 |

Todas são fisicamente admissíveis. Uma vez fechado o total, o resíduo de B é o simétrico do de A. Só há uma informação independente sobre as composições. O fecho global também não demonstra a exatidão dos três caudais.

**Alteração mínima.** Se o exercício se destina apenas a calcular uma composição, declarar os caudais e as análises das alimentações como exatos. **Preferência editorial.** Conservar os dados e pedir as três soluções. Terminar com uma ligação à secção *Balance residuals* de Diagnóstico. É uma ótima primeira aula sobre redundância de informação.

> **Proposta de enunciado em inglês**  
> Calculate the total and component balance residuals. Assume that the three flow rates are exact and that one composition is wrong. Find every single correction consistent with the balances. What additional information would allow you to identify the faulty analysis?

Na solução, acrescentaria uma subtileza. Repetir uma das análises com um método independente pode confirmar o erro nessa corrente. Se a repetição confirmar o valor original, ainda restam duas hipóteses. Pedir ao aluno uma estratégia para esse segundo caso.

### 2.2. Abaixo do refluxo mínimo, a separação especificada é inviável

[McCabe–Thiele](https://www.choupo.org/app/?workspace=methods&tool=mccabe) · [Ponchon–Savarit](https://www.choupo.org/app/?workspace=methods&tool=ponchon-savarit)

**Ensaio A.** Mantive benzeno/tolueno, líquido NRTL, vapor ideal, 1,01325 bar, alimentação líquida saturada, $x_F=0{,}50$, $x_D=0{,}95$ e $x_B=0{,}05$. Levei o cursor de refluxo ao mínimo permitido, $R=0{,}10$. O diagrama dá $R_{min}=1{,}107$ e apresenta um número infinito de andares, com contacto da reta de operação em $x\simeq0{,}500$.

A própria tabela dá $y^*(0{,}50)=0{,}7135$. A reta de retificação para o valor escolhido dá

$$
y_{op}(0{,}50)=\frac{0{,}10\times0{,}50+0{,}95}{1+0{,}10}=0{,}9091.
$$

A diferença é 0,1956 em fração molar. O ponto da alimentação assinalado corresponde à construção de **refluxo mínimo**. A reta para o refluxo escolhido passa acima da curva nesse ponto. O aluno consegue desmentir a legenda com os próprios dados da figura.

**Ensaio B.** Em Ponchon–Savarit usei etanol/água a 101 325 Pa, $x_D=0{,}80$, $z_F=0{,}30$, $x_B=0{,}02$ e alimentação líquida saturada. Variei apenas o refluxo.

| R | Ponchon–Savarit | Caudais molares constantes | Andar da alimentação nos dois métodos |
|---:|---|---|---|
| 2,00 | 9 andares | 9 andares | 7 |
| 1,90 | 10 andares | 10 andares | 8 |
| 0,30 | O resumo indica 18 andares e avisa que se atingiu o limite | A tabela assinala *pinch* para ambos | Sem solução para a especificação |

Os mínimos publicados no exemplo 7 são 0,856 e 0,848. A 0,30, os 18 passos podem ter interesse para inspecionar a construção interrompida. Identificá-los como andares de uma coluna induz em erro.

**Uma mesma convenção para os dois métodos**, com uma tolerância coerente com a resolução da construção.

| Regime | Texto proposto para a figura |
|---|---|
| Abaixo do mínimo | *Specified separation infeasible at this reflux ratio.* |
| No mínimo, dentro da resolução numérica | *Limiting pinch. The number of equilibrium stages tends to infinity.* |
| Acima do mínimo, atingida a composição de fundo | Apresentar a contagem, o critério para a última fração de andar e o tratamento do revaporizador. |
| Interrupção numérica sem atingir a composição | Dizer por que parou e quantos passos se desenharam. Deixar a contagem de andares por determinar. |

**Preservar o exemplo 7.** A comparação já usa os mesmos dados de equilíbrio. Com $R=2$, os dois métodos dão nove andares, embora os perfis de $L/V$ e os mínimos difiram. Acrescentaria a opção de escrever $R=0{,}852$ ou escolher um valor entre os dois mínimos calculados sem arredondamento. Seria um bom teste da diferença entre métodos perto do limite. É uma proposta de ensaio, não uma corrida que tenha realizado. Confirmar a resolução das curvas antes de interpretar uma diferença tão pequena.

Referência para a construção gráfica e os dois tipos de *pinch* em [NPTEL, Mass Transfer Operation 1, módulo 5, aula 5, figuras 5.19 e 5.20](https://archive.nptel.ac.in/content/storage2/courses/103103035/module5/lec5.pdf#page=4).

### 2.3. A diferença entre dois modelos não determina a incerteza

[Two electrolyte models side by side · problema 1](https://www.choupo.org/app/?workspace=methods&tool=electrolyte-side-by-side&step=problem-1-an-error-bar-from-two-models)

Para NaCl a 2,5 mol/kg e 70 °C, a solução apresenta $\gamma_\pm=0{,}6888$ com Pitzer-HMW e 0,6458 com Bromley. O ponto médio é 0,6673 e a semidiferença é 0,0215. A solução distingue a dispersão de um intervalo de confiança, mas ainda afirma que ela constitui um limite inferior da incerteza. A afirmação surge também na introdução e em *Limits*.

Há uma proposição rigorosa muito próxima do que se pretende ensinar. Para duas previsões $a$ e $b$ da mesma grandeza, com o mesmo estado padrão, e um valor verdadeiro $t$, a desigualdade triangular dá

$$
\max\{|a-t|,|b-t|\}\geq\frac{|a-b|}{2}.
$$

Portanto, **pelo menos um dos dois erros absolutos é igual ou superior a 0,0215** com os valores apresentados. Se $t=0{,}6673$, o erro do ponto médio é zero. Se $t=0{,}6888$, uma das previsões é exata. Em ambos os casos a dispersão mantém-se. Um erro sistemático comum também pode tornar ambas as previsões más apesar de quase coincidirem.

**Recomendação.** Mostrar os dois valores e o desvio relativo de −6,2% face a Pitzer-HMW. Designar o intervalo por *range of the two predictions*. Dar relevo à consequência no equipamento, que o capítulo já calcula. Na saída do vaso de osmose inversa, as recuperações apresentadas são 44,728% e 44,646%. A ordem de grandeza é oito centésimas de ponto percentual. Essa comparação ajuda a escolher o modelo para uma decisão concreta.

> **Proposta de substituição**  
> The two predictions span 0.6458 to 0.6888. At least one of them differs from the true value by 0.0215 or more. Their spread alone gives neither the error of the midpoint nor a coverage probability. Check the property against independent data and examine how the model choice affects the design quantity.

O [VIM, JCGM 200, entrada 2.26](https://jcgm.bipm.org/vim/en/2.26.html) ajuda a fixar a terminologia da incerteza de medição. O argumento sobre as duas previsões decorre diretamente da desigualdade acima.

### 2.4. Diafiltração com dois tampões e o alcance da regra de projeto

[Batch membrane filtration · construção gráfica](https://www.choupo.org/app/?workspace=methods&tool=batch-membrane&step=optimum-concentration-by-the-flux-concentration-construction) · [Ultrafiltration bench](https://www.choupo.org/app/?workspace=methods&tool=uf-virtual-lab)

A bancada faz uma distinção particularmente útil entre três concentrações. Nas condições indicadas na primeira comparação, a parábola por três pontos dá 73,2 g/L, a lei de gel para a lavagem isolada dá cerca de 110 g/L e o mínimo do tempo de concentração mais lavagem dá cerca de 78,3 g/L. A segunda estimativa extrapola o intervalo ensaiado de 5 a 80 g/L. Manteria esta tabela.

No capítulo seguinte, o passo 4 da construção gráfica e a discussão dos limites afirmam que o ótimo real se situa entre os ótimos medidos nos dois tampões extremos. O texto explica corretamente que a simulação apresentada só usa uma curva. **O facto de a composição passar de um tampão ao outro não garante que o ótimo fique entre os dois valores.** A escolha da menor concentração pode manter-se como regra empírica com a respetiva fonte.

#### Contraexemplo matemático independente do simulador

Suponha-se produto totalmente retido, massa de produto $M$ fixa, concentração $C$ constante durante a lavagem, área $A$ fixa e o mesmo número $N$ de diavolumes para todas as alternativas. Seja $u=n/N$ a fração da lavagem já decorrida. O tempo é

$$
t(C)=\frac{MN}{A C}\int_0^1\frac{du}{J(C,u)}.
$$

Basta um fluxo positivo que diminua com a concentração. Com $c=C/C_0$ e $J_0>0$, considere-se a família ilustrativa

$$
J(c,u)=\frac{J_0}{1+b(u)c^2},\qquad
b(u)=\frac{1-u}{4}+\frac{u}{9}+6u(1-u).
$$

Em cada extremo, o máximo de $cJ$ ocorre em $c=1/\sqrt{b}$. Obtêm-se 2 e 3. Durante a lavagem, o tempo é proporcional a $1/c+(85/72)c$ e o mínimo ocorre em $c=\sqrt{72/85}\simeq0{,}920$, **fora do intervalo [2, 3]**. O termo intermédio representa uma perda de fluxo mais intensa numa composição intermédia. Trata-se de uma função construída para testar a generalidade da afirmação, sem qualquer pretensão de representar os dados de PEG.

Uma condição suficiente simples seria mostrar que, em todas as composições intermédias, $CJ$ cresce abaixo do menor dos dois ótimos e decresce acima do maior, mantendo-se as hipóteses da integral. Para o laboratório, sugeriria medir uma composição intermédia quando a decisão de área ou tempo for sensível à escolha. Uma medição adicional pode revelar uma anomalia, embora não demonstre a condição em todo o intervalo.

> **Texto curto para o capítulo**  
> Use the lower of the two endpoint optima as a screening choice. The two endpoint measurements alone do not bound the optimum during buffer exchange. If intermediate mixtures depress flux, estimate wash time by integrating the reciprocal flux along the exchange.

A demonstração pode ficar numa nota de aprofundamento. A correção da frase e das limitações já resolve o essencial.

## 3. O resultado que aparece no ecrã pertence a que caso?

### 3.1. Coluna de vidro · associação transitória ao caso errado

[The glass column](https://www.choupo.org/app/?workspace=methods&tool=glass-column)

Esperei pela solução piloto, selecionei a industrial, aguardei o novo resultado e voltei à piloto. Observei a transição nos dois sentidos.

| Momento | Identificação visível | Andares | Potência do revaporizador |
|---|---|---:|---:|
| Piloto estabilizada | Piloto | 10 | 16,49 kW |
| Logo após a troca | Industrial de 15 andares | 10 | 16,49 kW |
| Industrial estabilizada | Industrial | 15 | 1 328,32 kW |
| Logo após o regresso | Piloto | 15 | 1 328,32 kW |
| Piloto estabilizada | Piloto | 10 | 16,49 kW |

A indicação do ficheiro do caso já tinha mudado durante a transição. É uma falha de apresentação reproduzida no browser. Os valores finais distinguem corretamente os dois casos. Uma captura para uma aula pode, entretanto, associar a potência a uma coluna errada.

**Correção.** Atualizar em conjunto o nome do caso calculado, os números, a figura e a proveniência. Enquanto a nova execução não terminar, mostrar que está em curso, deixando o resultado anterior explicitamente identificado ou substituindo-o por um espaço reservado. Experimentar também duas trocas rápidas e um cálculo interrompido. A aceitação depende da coerência do que fica visível em cada instante.

**Na vista 2D**, selecionei o prato de alimentação 5 da piloto. O cartão deu 366,56 K, $x_{benzeno}=0{,}4563$, $y_{benzeno}=0{,}6755$ e $K=1{,}480$. Os valores permitem conferir $K=y/x$. Há três pequenos problemas no desenho e no texto.

- *Reading a plate* promete caudais internos de líquido e vapor. O cartão observado não os apresenta e a legenda explica que o modelo não os publica. Adaptar a frase aos campos disponíveis.
- A escala de espessura das setas indica 0 kmol/h para a piloto. Usar algarismos significativos ou outra unidade.
- O desenho mostra posições numeradas de 1 a 10 dentro da coluna e um revaporizador separado. A legenda inclui o revaporizador nos dez andares. Se o décimo andar for o revaporizador, deslocar o número 10 para esse equipamento. Um aluno deve poder contar os pratos físicos diretamente na figura.

### 3.2. Distinguir o exemplo fixo do estado atual

Em McCabe–Thiele, o resumo resolve $R=1{,}440$ e obtém 14 andares. O gráfico abre em $R=2{,}00$ com 10,6 arredondados para 11. Ambos identificam o refluxo. Alinhar o estado inicial ou identificar o primeiro como *Worked example* e permitir repô-lo com um clique.

Em Psicrometria, o texto inicial continua a caracterizar o caso de 50% quando a tabela já mostra 100%. A separação é legítima se o exemplo de referência for identificado como tal. Ao passar para *Diagnosis* e voltar a *Gas-side chart*, reencontrei 50%. Uma ligação a uma secção também não identifica, só por si, os valores escolhidos pelo utilizador.

**Para preparar aulas**, começaria por um comando de cópia da figura com uma legenda autónoma. Incluir grandezas, unidades, condições, modelo, origem e identificação do caso. Só depois faria a partilha do estado por URL, começando pelos poucos controlos de Psicrometria e Ponchon. O gráfico já permite exportar PNG. O ganho está em preservar as condições em que foi obtido.

### 3.3. Avisos de validade que o leitor consiga interpretar

Em *Process formulation*, a mistura sai a 322,6 K e o aviso refere uma avaliação da pressão de vapor do etanol a 372,803 K, acima dos 369 K declarados. Em McCabe–Thiele, encontrei 11 avisos no estado inicial, dez de validade, incluindo uma avaliação para o tolueno a 591,75 K. Na carta psicrométrica, uma advertência refere 273,15 K face a um limite de 273,16 K.

A interface deixa por esclarecer se cada ocorrência pertence ao ponto final, a outra zona da curva, a uma tentativa interna ou a outro exemplo. Não deduzi a causa a partir da temperatura. Agrupar por propriedade e operação, dar o intervalo atingido, a gama declarada e a ligação ao resultado afetado. Se o motor não dispuser dessa informação, indicar que o impacto permanece por determinar. Conservar o texto integral acessível. Uma excursão de 0,01 K e uma extrapolação extensa merecem contexto diferente.

## 4. A organização vista por quem estuda

### 4.1. Mostrar a família antes dos cartões

Termodinâmica tem 37 entradas e Operações Unitárias tem 47. Juntas representam 84 de 144, cerca de 58%. Na janela ensaiada de 1 363 × 936 px, o catálogo aberto ocupava cerca de 13 800 px de altura. No primeiro ecrã vi os cartões sobre dicionários e registos de execução. O primeiro capítulo de Engenharia Química ficava abaixo.

Dentro de Secagem, em contrapartida, veem-se seis destinos coerentes. Dentro de Membranas são três. Em Destilação são doze. **O catálogo já tem os dados de que precisa.** A designação da família aparece nos resultados de *Find* e na própria navegação.

Sugiro um índice inicial compacto com os nove ramos e, sob cada ramo, os nomes das famílias. Em cada família, mostrar o capítulo de entrada e permitir expandir os restantes títulos. Exemplo para parte de Operações Unitárias, usando os conteúdos atuais.

| Família | Entrada direta | Restantes capítulos |
|---|---|---:|
| Movimento de fluidos | [Escoamento numa linha](https://www.choupo.org/app/?workspace=methods&tool=flow-in-a-line) | 7 |
| Destilação | [A coluna como sistema](https://www.choupo.org/app/?workspace=methods&tool=column-system) | 11 |
| Absorção e extração | [Contacto em contracorrente](https://www.choupo.org/app/?workspace=methods&tool=phase-contact) | 4 |
| Adsorção | [Capacidade, tanque, leito e regeneração](https://www.choupo.org/app/?workspace=methods&tool=adsorption-operation) | 7 |
| Secagem | [Balanços de água e energia](https://www.choupo.org/app/?workspace=methods&tool=drying-balance) | 5 |
| Membranas | [A membrana como separador](https://www.choupo.org/app/?workspace=methods&tool=membrane-separation) | 2 |

Deixaria *How Choupo works* acessível no topo como ligação de consulta. O início do índice principal seria *Process formulation*. A introdução do catálogo pode reduzir-se a duas linhas, com uma ligação visível para *Explore* junto dos diagramas de propriedades. A explicação das origens dos números cabe junto da legenda.

O filtro *Introductory* devolve 18 entradas e elimina por completo Formulação e Balanços, Operações Unitárias e Dinâmica e Controlo. Faz sentido que a entrada de uma família possa exigir conhecimentos prévios. **Nível e posição no percurso são propriedades diferentes.** Manter o nível e oferecer a entrada de cada família independentemente dele. Aproveitar a ordem já definida onde o primeiro capítulo cumpre essa função.

### 4.2. Pesquisa · duas portas com resultados diferentes

Ensaios feitos no campo do catálogo com todos os níveis ativos e no diálogo *Find* dentro da aplicação. O segundo também procura secções e texto. As contagens entre portas têm unidades diferentes. O critério útil é saber se aparece o destino procurado.

| Pesquisa | Catálogo | Aplicação ou controlo | Diagnóstico |
|---|---|---|---|
| Rankine | 0 | *Find* dá 5 resultados, com *Steam cycle* em primeiro | O título alternativo *steam cycle* funciona no catálogo. |
| UF | 5, sem a bancada de UF | *Find* dá 7 e inclui a bancada | A sigla falha precisamente num destino central. |
| RO | 135 em 144 | *Find* dá 11 e começa por propriedade intelectual | Dar prioridade a osmose inversa e à família de membranas. |
| McCabe-Thiele | 2 | *Find* dá 7 | Hífen simples reconhecido. |
| McCabe–Thiele | 0 | *Find* dá 0 | O travessão curto é suficiente para perder o destino. |
| degrees of freedom | 1, apenas a coluna | *Find* dá 36 resultados | Destacar também a contagem de especificações do misturador. |
| distillation | 8, sem Ponchon–Savarit | A família contém 12 capítulos | Permitir pesquisar pelo nome da família. |
| a closure that fails on one component | — | *Find* dá 1 resultado, sobre estabilidade de fases | A expressão consta do título do problema 3 aberto no mesmo ecrã. |
| psicrometria | 0 | *psychro* dá a carta no catálogo | Para utilização no IST, acrescentar equivalentes portugueses frequentes. |

**Intervenção pequena.** Partilhar entre as duas pesquisas a normalização de texto, os nomes alternativos e as siglas. Para siglas curtas, privilegiar palavras completas. Dar prioridade ao título exato, nome alternativo, título de secção ou problema, família e, por fim, texto corrido. Manter a pesquisa de texto integral na aplicação. Quando o catálogo não tiver um destino, oferecer a passagem para *Find* com o termo preenchido.

Testaria a posição do destino relevante entre os três primeiros. Não fixaria o número de resultados, que irá mudar com o crescimento da coleção.

### 4.3. As hiperligações técnicas que já funcionam devem ser o padrão

Segui a ligação a partir de [Gibbs · mínimo da energia](https://www.choupo.org/app/?workspace=methods&tool=gibbs-chemical-potential&step=equilibrium-as-the-minimum-of-the-gibbs-energy) para [tangente comum e regra da alavanca](https://www.choupo.org/app/?workspace=methods&tool=how-many-phases&step=common-tangent-and-the-lever-rule). O destino abriu na secção indicada. O botão de regresso devolveu-me ao argumento original. A ligação explica por que vale a pena interromper a leitura. É o comportamento a conservar.

No mesmo capítulo, na tabela [Where the subject divides](https://www.choupo.org/app/?workspace=methods&tool=gibbs-chemical-potential&step=where-the-subject-divides), a entrada sobre fases em contacto ainda é dada como por escrever. [Phases in contact](https://www.choupo.org/app/?workspace=methods&tool=phases-in-contact) já existe e cobre precisamente regra das fases, valores de K, bolha e orvalho. Verifiquei também que as células dessa linha e da mistura reativa não continham ligação nem botão.

**Solução de manutenção.** Guardar na remissão o identificador do capítulo e, quando existir, o da secção. Obter o título e a ligação do registo atual. A explicação física da passagem fica escrita localmente. Uma remissão para conteúdo previsto pode continuar a ser texto, desde que não sobreviva à publicação do destino. Usar ligações reais que também permitam abrir num novo separador. Aproveitar o regresso contextual já existente.

Não eliminaria em bloco as indicações de matéria em falta. A solução iónica geral, a introdução ao equilíbrio reacional e a resposta temporal do tanque pedem decisões editoriais diferentes.

### 4.4. Dentro da página, distinguir secção, exemplo e problema

O índice de *Process formulation* anuncia 19 capítulos dentro de um capítulo. O de [Optimisation of a flowsheet](https://www.choupo.org/app/?workspace=methods&tool=optimizers) anuncia 52, incluindo 22 títulos de nível 4 e 30 de nível 5. Um estudante pode querer apenas a seleção do método ou o [exemplo MT1](https://www.choupo.org/app/?workspace=methods&tool=optimizers&step=a-comparison-not-reached-optim14-and-the-mt1-problem).

- Usar *Contents* ou *Sections* no botão. Mostrar os títulos principais e expandir os exemplos da secção corrente. Conservar a pesquisa direta nos dois níveis.
- Identificar no índice as secções *Problems*, *Limits* e *References*. Manter o documento contínuo e as soluções recolhidas.
- Em Otimização, colocar a escolha do método junto da entrada. Usar a dificuldade de MT1 como exemplo de avaliação crítica da convergência. Guardar os pormenores de implementação nas subseções próprias.
- Em tabelas técnicas, reservar a cor para distinguir grandezas, estados e avisos. Reduzir a repetição de etiquetas quando toda a tabela tem uma única origem. Onde motor e cálculo local coexistam, manter a distinção por coluna.
- Dar nomes acessíveis aos cursores de refluxo, composição e qualidade da alimentação. Nos diagramas de McCabe e Ponchon, a árvore de acessibilidade mostrou os cursores sem nome. Verificar com teclado se é possível identificar a grandeza antes de lhe alterar o valor.

## 5. O que completar e o que aproveitar

### A primeira lacuna a fechar é a resposta temporal de um tanque

O capítulo de formulação assinala esta lacuna. [Where to put a control loop](https://www.choupo.org/app/?workspace=methods&tool=loop-placement) já trata o nível como variável integradora. [Bode](https://www.choupo.org/app/?workspace=methods&tool=bode) tem o tanque de traçador, a equação diferencial e a resposta sinusoidal do motor. A ligação em falta pode ser curta.

Retomaria o tanque de duas entradas de Formulação, com uma mudança de hipótese de cada vez.

| Situação | Equação e hipótese | O que sobrepor no gráfico |
|---|---|---|
| Inventário variável | $dV/dt=Q_{in}-Q_{out}$, líquido de densidade constante, saída imposta | Degrau no caudal de entrada, rampa de volume e respetivo declive. |
| Traçador a volume constante | $\tau\,dc/dt=c_{in}-c$, mistura perfeita, $Q_{in}=Q_{out}=Q$, $\tau=V/Q$ | Degrau de concentração, resposta do motor e valor a uma constante de tempo. |
| A mesma experiência em frequência | $G(s)=1/(1+\tau s)$ | Ligar ao ponto já medido em Bode para $\omega\tau=1$. |

O ponto pedagógico é a condição imposta à saída. Com saída proporcional ao nível, o primeiro modelo também pode ter autorregulação. Dizer simplesmente que um tanque é um integrador cria a dificuldade que o segundo exemplo terá depois de desfazer.

Na execução de Bode, em $\omega\tau=1$, encontrei razão de amplitudes 0,7071 e fase de −45,180° contra −45° da expressão contínua. O texto explica os 0,18° pelo sinal mantido em cada passo. **Este detalhe é uma das melhores demonstrações da utilidade do Choupo.** O estudante pode explicar uma discrepância reproduzível entre equação e experiência numérica.

### Nos restantes ramos, começaria com ligações a material existente

| Ramo | Intervenção proposta |
|---|---|
| Termodinâmica | Em [System, state and balances](https://www.choupo.org/app/?workspace=methods&tool=thermodynamic-system), converter a descrição final dos percursos em entradas para substância pura, equilíbrio de fases, reações e soluções iónicas. Manter Gibbs como ligação transversal. |
| Equilíbrio químico | Ligar as secções finais de [Standard state](https://www.choupo.org/app/?workspace=methods&tool=standard-state) ao [mapa de equilíbrio](https://www.choupo.org/app/?workspace=methods&tool=equilibrium-landscapes). Ver se um aluno consegue passar de $\Delta_r G^\circ$ a $K$, quociente reacional e extensão de reação antes de criar outra introdução. |
| Eletrólitos | Usar [Bjerrum](https://www.choupo.org/app/?workspace=methods&tool=bjerrum) para separar pH imposto de pH calculado por eletroneutralidade. Antes de escolher Davies, Pitzer ou eNRTL, mostrar base de composição, espécies, componentes conservados e equações independentes. |
| Transporte | A família de três entradas começa pelos grupos adimensionais. Oferecer antes uma passagem curta por fluxo, gradiente, propriedade de transporte e resistência, com remissões para [transferência de calor](https://www.choupo.org/app/?workspace=methods&tool=heat-between-two-streams) e [dois filmes](https://www.choupo.org/app/?workspace=methods&tool=one-flux-many-units). |
| Absorção | Na primeira introdução de $K_y a$ em [altura de enchimento](https://www.choupo.org/app/?workspace=methods&tool=transfer-unit), ligar à definição da força motriz e à conversão de coeficientes em *Mass-transfer coefficients*. O capítulo especializado pode continuar mais adiante. |
| Reciclos | A partir do tanque, passar pela [purga e razão de alimentação](https://www.choupo.org/app/?workspace=methods&tool=limiting-reactant) antes do método numérico. Apresentar o corte do ciclo em [Tear streams](https://www.choupo.org/app/?workspace=methods&tool=tear-streams), depois substituição direta, relaxação e Wegstein. |
| Segurança | No diagrama de Van Heerden, ligar ao balanço transiente de [falha de arrefecimento](https://www.choupo.org/app/?workspace=methods&tool=process-safety). Explicar que as duas análises respondem a perguntas distintas e usam casos diferentes. |
| Economia | Remeter de custo de capital e fluxo de caixa para o [caso PTA de Sines](https://www.choupo.org/app/?workspace=methods&tool=sines-pta). O perímetro do investimento, a quantidade máxima contratada e as perdas que se sobrepõem justificam o estudo de caso. |

### Três formatos que conservaria

1. **Derivação a partir de um sistema físico.** Secagem calcula a água a remover e só depois distingue ar, vácuo e vapor sobreaquecido. Manter a psicrometria como desenvolvimento da via com gás. Colocar a carta antes do balanço geral faria o aluno confundir uma variante com o princípio geral.
2. **Laboratório com dados imperfeitos.** A bancada de UF põe resultados de grupos de alunos ao lado do modelo. Preservar os dados originais e as discrepâncias. Distinguir a campanha gravada da bancada dos cálculos interativos da instalação. Na passagem entre ambas, mostrar que a rejeição de sal usada na estimativa inicial pode mudar.
3. **Caso que expõe um limite do método.** Em MT1 o capítulo apresenta a diferença para a solução publicada e a dificuldade da relaxação. É mais útil para uma aula de projeto do que um segundo caso em que tudo converge.

Não imporia uma pergunta inicial, o mesmo número de exercícios ou uma sequência rígida de elementos a todas as páginas. O aluno que procura uma equação deve poder consultá-la imediatamente. Quem está a estudar pela primeira vez precisa de perceber onde começam e acabam as hipóteses.

## 6. Ensaios úteis para uma aula ou para repetir depois das alterações

Os valores abaixo foram observados na aplicação. A bancada usa a série gravada na experiência indicada. As contas independentes nas secções anteriores servem para verificar conclusões ou construir contraexemplos.

| Página e intervenção | Resultado observado | Utilização em aula |
|---|---|---|
| [Psicrometria](https://www.choupo.org/app/?workspace=methods&tool=psychro) a 30 °C e 101 325 Pa. Passar de 50 para 100% de humidade relativa. | A razão de humidade passou de 0,01332 a 0,02721 kg/kg de ar seco. Orvalho, bolbo húmido e saturação adiabática passaram de 18,4, 21,7 e 22,0 °C para 30,0 °C nos três casos. | Discutir por que duas temperaturas próximas no ar insaturado coincidem na saturação. |
| [Bancada de UF](https://www.choupo.org/app/?workspace=methods&tool=uf-virtual-lab). Passar de 20 a 80 g/L a 4 bar e depois para 6 bar. | O fluxo passou de 33,01 a 16,11 L/(m² h) e permaneceu em 16,11 ao subir a pressão. A 80 g/L, 10 mL demoraram 62,07 s em 0,036 m². | Recalcular o fluxo pelo cronómetro e comparar o patamar idealizado com os dados dos alunos. |
| [Van Heerden](https://www.choupo.org/app/?workspace=methods&tool=vanheerden). Manter a alimentação a 284,3 K. Introduzir estimativas iniciais de 340, 290 e 303 K. | O motor encontrou sempre três raízes e apresentou, por ordem, 336,55, 292,43 e 302,61 K. A terceira é a raiz intermédia e viola o critério dos declives. | Distinguir estimativa inicial do solver, estado inicial físico e estabilidade. A estimativa numérica não é uma manobra de arranque. |
| [Bomba e sistema](https://www.choupo.org/app/?workspace=methods&tool=pump-system). Aumentar o desnível de 2 para 10 m, com 2 kW e eficiência 0,65. | O ponto interpolado passou de 3 543 kmol/h e 0,7321 bar para 2 187 kmol/h e 1,187 bar. | Conferir o produto caudal volumétrico vezes pressão. Explicar por que uma bomba de potência imposta não fornece a curva de um fabricante. |
| [Bode](https://www.choupo.org/app/?workspace=methods&tool=bode). Passar do PI inicial para P, mantendo os outros parâmetros. | A margem de fase passou de 68,5° a 89,2° e a de ganho de 12,4 a 12,9 dB. | Separar a medição do tanque feita pelo motor da composição da malha calculada na página. Evitar escolher o controlador apenas pela margem. |

## 7. Critérios para dar a revisão por concluída

- [ ] A solução do tanque distingue deteção de inconsistência e identificação da medição errada.
- [ ] Em ambos os métodos de destilação, os regimes abaixo, no limite e acima do refluxo mínimo têm mensagens distintas. Um número de passos interrompidos nunca aparece como dimensionamento.
- [ ] A comparação de eletrólitos usa a mesma interpretação no cartão, introdução, problema resolvido e limites.
- [ ] A regra dos dois tampões aparece com o seu domínio de aplicação e a indicação de que a simulação apresentada usa uma curva.
- [ ] Todas as fases da troca piloto → industrial → piloto mantêm caso, origem, desenho e valores coerentes.
- [ ] O capítulo de Gibbs remete para a entrada de equilíbrio de fases publicada. Uma ida à tangente comum permite regressar à secção original.
- [ ] Rankine, UF, RO, os dois traços de McCabe–Thiele e o título do problema do tanque devolvem o destino esperado entre os primeiros resultados.
- [ ] Um aluno consegue localizar o balanço geral de um secador sem conhecer a palavra *psychrometrics*. Um docente consegue retirar uma figura com as condições do cálculo identificadas.

Aproveitaria os testes existentes das páginas e da pesquisa para os comportamentos automáticos. Reservaria a revisão humana para as inferências físicas, os enunciados e a legibilidade das figuras. Não acrescentaria um programa de verificação por recomendação.

**Se só houver tempo para uma alteração de conteúdo**, escolheria o problema 3 do tanque. Com três linhas de álgebra, o aluno passa de fechar um balanço a determinar o que os dados permitem saber. Essa passagem vale a pena logo na primeira aula.

