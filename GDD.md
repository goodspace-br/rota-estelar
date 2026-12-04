# Rota Estelar — Documento de Game Design

Jogo de pilotagem de nave para navegador (PC e celular). Partimos do protótipo de voo (física com passo fixo, CONFIG e painel de ajuste) e o transformamos num jogo divertido, com desafio, progressão e história leve. Nada complicado.

**Personagem principal:** **Neo**, o piloto que faz as entregas e os resgates.
**Elenco do rádio:** Ondina (despachante), Dante (minerador da Lua Ferrugem), Dra. Luma (cientista em Vendaval).

Trabalhamos em etapas. Antes de cada uma: premissas e plano em poucas linhas. Ao fim: publicar no GitHub Pages (goodspace-br), passar o link e parar para teste.

---

## Princípios

- Divertido primeiro. Missões de 30–60 s, recomeço instantâneo após explodir, zero tela de espera.
- O desafio é pilotar e pousar, não economizar combustível.
- Combustível generoso; a nave reabastece automaticamente ao pousar numa plataforma.
- Pouco texto, interface clara, funciona no PC e no celular.

---

## Etapa 1 — Amortecedores ✅

- Cada perna é uma suspensão mola-amortecedor: força = k × compressão − c × velocidade de compressão, aplicada no ponto da perna (gera torque).
- Compressão visível da perna, quique leve em pouso forte, tombamento possível em terreno inclinado.
- Pouso válido: as duas pernas apoiadas, nave estável e quase parada.
- k e c no CONFIG e no painel de ajuste.

## Etapa 2 — Estrutura do jogo ✅

Telas (fluxo enxuto): **Início → Mapa do sistema (hub) → Missão → Resultado → volta ao Mapa.**

- **Início:** Jogar, Dificuldade, Modo Laboratório.
- **Mapa:** planetas como ícones; planeta bloqueado mostra o requisito; ao tocar, lista as missões com estrelas.
- **Garagem** (acessível pelo Mapa): loja de upgrades.

**Dificuldade** (trocável a qualquer momento nas opções, sem perder progresso):

| Nível | Limites de pouso | Combustível | Extra |
|---|---|---|---|
| TRANQUILO | folgados | infinito | o casco aguenta 2 batidas leves |
| PILOTO (padrão) | normais | generoso | — |
| VETERANO | rígidos | justo | +50% de créditos |

**Estrelas por missão (1 a 3):** 1 = pousou; 2 = pouso suave; 3 = pouso suave + tempo abaixo da meta. O combustível NÃO conta para estrelas.

**Créditos:** cada missão paga um valor-base + bônus por estrela. Repetir missão paga só a diferença de estrelas novas, mais 20% do valor-base, para permitir "farmar" um pouco sem quebrar o jogo.

**Rádio:** mensagens curtas na tela antes e depois de cada missão, em caixa de diálogo com o nome de quem fala, avanço por toque/espaço e botão "Pular".

**Modo Laboratório:** o painel de ajuste livre atual, num cenário aberto, sem pontuação.

Progresso, créditos, upgrades e dificuldade salvos em localStorage (com try/catch).

Som estilo cinematográfico, aventura, combinando com a situação do jogo.

## Etapa 3 — Fatia vertical: 2 planetas, 6 missões, garagem ✅

Objetivo: validar se o ciclo missão → créditos → upgrade → missão mais difícil é divertido.

- **Planeta 1 — LUA FERRUGEM:** gravidade baixa, sem atmosfera, terreno avermelhado.
- **Planeta 2 — VENDAVAL:** gravidade média, atmosfera com arrasto e vento (constante na missão 4, rajadas na 5 e 6), céu esverdeado. Desbloqueado ao completar a Lua Ferrugem.

**Garagem** (2 upgrades, 3 níveis cada, custos crescentes):
- **MOTOR:** +empuxo por nível (e leve aumento de massa, para manter o trade-off).
- **AMORTECEDORES:** suspensão melhor e limites de pouso um pouco mais folgados por nível.

Calibrar os custos para que o jogador consiga 1 upgrade após a Lua Ferrugem e sinta diferença real em Vendaval.

**Tipos de missão:**
- **ENTREGA:** decolar, navegar e pousar na plataforma de destino.
- **RESGATE:** pousar na plataforma do passageiro, esperar 2 s embarcando (barra de progresso, a nave precisa ficar parada), decolar e pousar no destino. O passageiro aumenta levemente a massa da nave.

### Roteiro das missões e do rádio

**ABERTURA** (primeira vez que entra no Mapa)
- ONDINA (despachante): "Bem-vindo à Rota Estelar, Neo. A rede de transporte caiu e as colônias estão isoladas."
- ONDINA: "Sobraram naves pequenas como a sua. Velha, mas pousa onde cargueiro nenhum pousa."
- ONDINA: "Primeira parada: Lua Ferrugem. Gravidade baixa, ótima pra pegar a mão."

**MISSÃO 1 — Primeira entrega** (Lua Ferrugem, ENTREGA)
Cenário: pouso quase vertical, terreno suave, plataforma próxima. Dica na tela: "Segure ↑ para frear a queda".
- Antes — ONDINA: "Caixa de filtros de ar pro Dante. Ele espera há três semanas."
- Depois — DANTE (minerador): "Filtros! Achei que tinham esquecido da gente aqui em cima."

**MISSÃO 2 — Peças no vale** (Lua Ferrugem, ENTREGA)
Cenário: plataforma no fundo de um vale estreito, rochas no caminho.
- Antes — DANTE: "A broca quebrou de novo. As peças precisam chegar aqui no vale."
- DANTE: "Cuidado com as paredes. O último piloto que tentou ainda está lá. Brincadeira. Acho."
- Depois — DANTE: "Pousou bonito, Neo. Vou pedir sempre você."

**MISSÃO 3 — Carona do Dante** (Lua Ferrugem, RESGATE)
Cenário: buscar o Dante numa plataforma alta e levá-lo até a base, do outro lado de uma cordilheira.
- Antes — DANTE: "Tem um barulho estranho no rádio da mina. Preciso levar o gravador até a base."
- Depois — ONDINA: "Dante, isso aí é só estática."
- DANTE: "Estática não repete o mesmo padrão a cada 40 segundos."
- ONDINA: "...Vou analisar. Neo, Vendaval está te esperando."

**MISSÃO 4 — Remédios contra o vento** (Vendaval, ENTREGA)
Cenário: vento lateral constante; plataforma à frente de uma torre.
- Antes — ONDINA: "Vendaval tem atmosfera. Isso quer dizer ar freando a nave e vento empurrando."
- ONDINA: "A Dra. Luma precisa de remédios na estação. Compense o vento antes de descer."
- Depois — DRA. LUMA (cientista): "Chegou inteiro? Em Vendaval isso é raro. Obrigada."

**MISSÃO 5 — Antena no topo** (Vendaval, ENTREGA)
Cenário: rajadas variáveis; plataforma pequena no alto de uma torre de antena.
- Antes — DRA. LUMA: "Minha antena precisa de uma peça nova. Fica no topo da torre."
- DRA. LUMA: "As rajadas vêm em ondas. Espere a calmaria e desça."
- Depois — DRA. LUMA: "Antena funcionando. E... captei uma coisa estranha."

**MISSÃO 6 — O sinal** (Vendaval, RESGATE)
Cenário: rajadas fortes; buscar a Dra. Luma num posto de campo e levá-la à estação principal.
- Antes — DRA. LUMA: "O sinal que o Dante gravou não vem de nenhuma colônia. Vem de fora do mapa."
- DRA. LUMA: "Me leve até a estação principal. Preciso do computador grande."
- Depois — DRA. LUMA: "Não é aleatório. São coordenadas."
- ONDINA: "Coordenadas de um lugar que não existe nos nossos mapas."
- ONDINA: "Neo, continue com as entregas. Mas fique de ouvido no rádio."

**Clímax da M6 (o final épico):** quando a Dra. Luma embarca, a tempestade fecha: rajadas de até 10 m/s contra o sentido de voo, chuva, relâmpagos com trovão e trilha de clímax. Rádio curto durante o voo (não pausa):
- ONDINA: "Neo, a tempestade está fechando. Você tem uma janela, não duas."
- DRA. LUMA: "O sinal ficou mais forte. Parece que está... respondendo à tempestade."
- NEO: "Segura firme, doutora. A gente desce na calmaria."
- (a menos de 45 m da estação) ONDINA: "Estação à vista. Luzes de pouso acesas pra você."

Cena final (≈7 s, pula com toque/espaço): a tempestade cessa, a câmera se afasta, a antena da estação dispara um feixe com o sinal para o céu (anéis + bipes no padrão do gravador), "SINAL RECEBIDO — Não é ruído. É uma mensagem." Depois: rádio "depois", resultado e a tela "Continua...".

*(Falas do clímax escritas na Etapa 3 — revisar.)*

Tela final da fatia: "Continua..." + total de estrelas.

## Etapa 4 — Polimento da fatia vertical

- Sons (Web Audio sintetizado): motor, pouso, estrela, explosão, crédito, bip do rádio.
- Efeitos: estrelas animadas no resultado, partículas de vento em Vendaval, poeira ao pousar.
- Indicador de vento na tela (seta + força).
- Teste no celular: botões grandes, textos legíveis, caixa de rádio sem cobrir a nave.

## Capítulo 2 — Eco, o planeta do sinal ✅ (falas para revisão)

Missões mais longas e variadas. Eco libera ao completar Vendaval.

| # | Missão | Tipo | Novidade | Surpresa do planeta |
|---|---|---|---|---|
| M7 | A travessia | VIAGEM | Decolar de Vendaval, subir até o espaço (gravidade e vento somem com a altitude), cruzar o cinturão de asteroides quase sem gravidade e frear antes de pousar em Eco. 3 boias: tanque cheio e recomeço na última boia. | — |
| M8 | A caverna que canta | ENTREGA | Caverna com teto, escura, iluminada pelo farol da nave e por cristais. | Gêiseres: borbulham 1,3 s e depois sopram a nave para cima por 1,5 s. |
| M9 | Noite em Eco | RESGATE (Dante) | Pouso noturno só com farol, luzes das plataformas e cristais. | Pulsos de gravidade: a cada 8 s os cristais brilham, e a gravidade cai para 20% por 2,2 s. |

Final do capítulo 2 (primeira conclusão da M9): "FIM DO CAPÍTULO 2 — Continua...".

Roteiro (rascunho, para revisão do autor):
- **M7 antes:** LUMA "As coordenadas apontam pra Eco, o planeta vizinho. Ninguém pousa lá há quarenta anos." / ONDINA "Suba até sair do ar de Vendaval. Lá em cima não tem vento nem freio: tudo que você acelerar, vai ter que frear." / ONDINA "Deixei boias no caminho. Se der errado, você recomeça na última."
- **M7 em voo:** boia 1 ONDINA "Fora da atmosfera. Daqui pra frente é inércia pura." · boia 2 NEO "Cinturão de pedras. Devagar e sempre." · boia 3 LUMA "A gravidade de Eco está te puxando. Freie antes de descer!" · perto ONDINA "Clareira marcada. Primeiro pouso em Eco em quarenta anos. Sem pressão."
- **M7 depois:** NEO "Pousado em Eco. O chão... está vibrando." / LUMA "Não é o chão, Neo. É o sinal. Ele vem de dentro do planeta."
- **M8 antes:** LUMA "O sinal sai de uma caverna perto da clareira. Preciso de um sensor lá dentro." / LUMA "Lá embaixo é escuro. Seu farol aponta pra onde a nave aponta."
- **M8 em voo:** NEO "Escuro como a mina do Dante. Só que mais bonito." · NEO "Opa! O chão está borbulhando." · LUMA "Gêiser! Espere soprar. Depois passe." · LUMA "Câmara à frente. Pouse bem no meio, por favor."
- **M8 depois:** LUMA "Sensor ligado. A caverna inteira vibra na frequência do sinal." / ONDINA "Neo, notícia ruim. O Dante pegou a nave da mina e veio atrás de você." / ONDINA "Perdemos contato com ele há uma hora."
- **M9 antes:** ONDINA "O último sinal do Dante veio do outro lado das colinas. E já anoiteceu." / LUMA "Cuidado: a gravidade aqui pulsa no ritmo do sinal. Os cristais brilham antes."
- **M9 em voo:** NEO "A nave ficou leve! O que foi isso?" · LUMA "Pulso de gravidade. Alivie o motor e espere passar." · DANTE "Neo! Eu sabia que você vinha. Achei uma coisa que você precisa ver." · ONDINA "Clareira à vista. Traz esse teimoso pra casa."
- **M9 depois:** DANTE "Lá no fundo do vale tem uma estrutura. Lisa, enorme. Não fomos nós que construímos." / LUMA "E o sinal mudou. Agora ele aponta pra fora do sistema." / NEO "Então a rota continua."

## Final — A estrutura e o último pedido ✅ (falas para revisão)

**História:** a estrutura foi construída por uma civilização antiga, hoje quase extinta. Há 40 anos, um teste de arma avançada deu errado e deixou Eco instável (pulsos de gravidade, gêiseres, interferência); as colônias abandonaram o planeta. A última nave sobrevivente fugiu e ficou à deriva no limite do sistema. A estrutura repete o pedido de socorro dela — é o "sinal". No final, Neo leva suprimentos e resgata a tripulação.

| # | Missão | Tipo | Desafio | Cena |
|---|---|---|---|---|
| M10 | A estrutura (Eco) | ENTREGA (Luma a bordo) | Descer um cânion escuro: pedras despencam das paredes (poeira avisa 1,2 s antes), pulsos de gravidade mais fortes. Pouso no topo do monólito. | A estrutura projeta um holograma: os construtores, a arma dando errado, a nave fugindo. A Luma decifra. |
| M11 | O último pedido (Nave à deriva) | RESGATE em 2 viagens | Quase sem gravidade e sem ar. Doca no topo da nave alienígena; hangar com entrada só pela popa. Depois do 2º embarque, o reator tem 80 s. Bater depois da 1ª viagem recomeça no cargueiro. | A nave alienígena explode atrás do cargueiro; a tripulação de silhuetas de luz aparece no convés. "RESGATE COMPLETO", depois FIM com créditos. |

Falas (rascunho): estão em `missoes.js` (M10: before/talk/holoLines/after; M11: before/talk/after).

## Fora do escopo por enquanto

Carga pendurada no cabo, plataformas que se movem e upgrades além de motor e amortecedores.

## Código

- Arquivos: `index.html` (telas e estilo), `config.js` (CONFIG, dificuldades, upgrades, economia), `missoes.js` (**planetas, missões e falas do rádio — só dados, para editar fácil**), `fisica.js` (mundo, nave, pernas, colisões, partículas), `render.js` (câmera e desenho), `audio.js` (motor, efeitos e trilha), `jogo.js` (telas, fluxo das missões, HUD, save, loop).
- Scripts comuns, sem build: abre direto no navegador.

---

## Decisões de implementação (registro)

- **Parâmetros derivados do CONFIG:** gravidade do planeta = `CONFIG.gravity × gravityMul` (Lua ×0,6; Vendaval ×1,2). Dificuldade e upgrades também multiplicam valores do CONFIG, então o que se ajusta no Laboratório vale nas missões.
- **Painel de ajuste** só no Modo Laboratório (nas missões quebraria o desafio).
- **Pouso suave** = todos os pousos da missão PERFEITO ou BOM (DURO não conta).
- **Desbloqueio:** missões de um planeta liberam em sequência; o próximo planeta libera quando todas as missões do anterior forem concluídas.
- **Rádio "antes"/"depois"** aparece só na primeira vez de cada missão (replays e recomeços não repetem).
- **Combustível** em segundos de propulsor principal; laterais gastam 35%. Ao pousar em qualquer plataforma, enche o tanque. Sem combustível, os propulsores param.
- **Batida leve (TRANQUILO):** casco/toque acima do limite até `CONFIG.lightHitSpeed` (6 m/s) gasta 1 ponto de casco e a nave ricocheteia; 0,8 s de invulnerabilidade.
- **Economia (Lua Ferrugem):** bases 60/80/100, bônus 20/25/30 por estrela → 315 a 465 créditos na primeira passada. Upgrades nível 1: Motor 260, Amortecedores 220 → dá 1 upgrade com folga; os dois só com quase tudo 3 estrelas.
- **Trilha:** procedural, em Ré menor (i–VI–III–VII), com climas de título (trompa + tímpano), mapa (arpejo calmo), missão (pulso tenso) e fanfarra de missão cumprida.
- **Atmosfera (Vendaval):** arrasto linear de 0,3/s; o vento age pelo arrasto, `a = arrasto × (vento − v)`. Por isso o empurrão é máximo com a nave parada e some quando ela acompanha o vento.
- **Vento vs. limite de ângulo:** no esquema A a única força lateral vem de inclinar a nave. Para ficar parado contra o vento é preciso inclinar ≈ atan(arrasto × vento / g). Com 5 m/s isso dava ~15°, acima do limite de pouso (10°). Por isso: M4 com vento constante de 3 m/s (~7° de inclinação para segurar posição); nas rajadas o pico é forte (7–8 m/s) e a calmaria é fraca (0,5–1 m/s), então descer na calmaria é a solução.
- **Rajadas:** ciclo com ~60% de calmaria, subida suave, pico e descida (M5: ciclo de 9 s, pico 7 m/s; M6: ciclo de 8 s, pico 8 m/s contra o sentido de voo).
- **Economia (Vendaval):** bases 120/140/170, bônus 35/40/45 por estrela.
- **Teste automático:** um piloto automático com compensação de vento completa as 6 missões; a M6 fica bem mais estável com Motor nível 1 (sem ele, o robô ainda falha às vezes), o que é a progressão desejada. As metas de tempo ainda precisam de teste humano.
- **Tela final:** "Continua..." + total de estrelas aparece na primeira conclusão da M6.
- **Viagem (M7):** cada planeta puxa com sua gravidade só perto dele e abaixo do topo da atmosfera (transição suave entre 200 m e 130 m de altitude); no espaço sobra 3% da gravidade. O céu, o chão e o zoom da câmera acompanham. Cair no vazio ou subir demais = "Perdido no espaço".
- **Boias:** passar da boia enche o tanque e grava o tempo. Bater recomeça na última boia, com o tempo de quando passou por ela. A pausa tem "Recomeçar do início".
- **Falas em voo:** gatilhos por boia, tempo, posição, embarque, proximidade do destino, primeiro gêiser e primeiro pulso. Ficam numa fila e não se repetem ao recomeçar.
- **Teste automático (Eco):** um piloto por pontos de rota completa M7, M8 e M9 em PILOTO e VETERANO (com rota que desvia dos asteroides). Metas: M7 1:35, M8 0:50, M9 1:10, a confirmar com teste humano.
- **Celular em pé:** objetivo desce para baixo do painel e as falas em voo ficam acima dos botões.
- **Final:** M10 usa `falls` (pedras só caem com a nave dentro do cânion, abaixo de y 640) e `ending: 'estrutura'`. M11 usa `route` (pickup → drop → pickup → dest), `reactor` (80 s) e `ending: 'resgate'`. Desembarcar salva o ponto: bater depois recomeça pousado no cargueiro, com a viagem anterior já contada.
- **Teste automático (final):** M10 ≈ 42 s e M11 ≈ 266 s (robô lento e cuidadoso); metas M10 0:50 e M11 3:00. O reator começou com 45 s, mas o robô não conseguia voltar a tempo; ficou em 80 s.
- **Celular:** as falas em voo trocam de lado (cima/baixo) quando a nave fica atrás delas.
