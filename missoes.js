'use strict';
// =====================================================================
// DADOS DO JOGO — planetas, missões e falas do rádio.
// Este arquivo é só dados: edite à vontade sem mexer na lógica.
//
// Coordenadas em px de mundo (10 px = 1 m). y cresce PARA BAIXO.
// terrain: pontos de controle [x, y] da linha do chão (o jogo liga os pontos
//          e adiciona irregularidade "rough"). As bordas viram paredões sozinhas.
// pads:    plataformas { id, x (centro), w (largura), y (altura do topo), label }.
//          Se a plataforma ficar bem acima do chão, o jogo ergue uma torre embaixo.
// rocks:   rochas flutuantes [cx, cy, raio, semente].
// pillars: pilares [x1, x2, topo].
// masts:   antenas [x, topo] (sólidas, desenhadas como treliça com prato).
// start:   { pad: 'id' } (nasce pousado) ou { x, y } (nasce no ar).
// wind:    vento da missão (veja Vendaval). drag do planeta = arrasto do ar.
// type:    'entrega' (pousar em dest) | 'resgate' (pousar em pickup, esperar o
//          embarque, depois pousar em dest).
// par:     tempo-meta em segundos (3ª estrela). fuel: segundos de propulsor (PILOTO).
// base / starBonus: créditos.
// radio:   before/after = listas de [QUEM, 'fala'].
// talk:    falas curtas em voo: [gatilho, QUEM, 'fala']. Gatilhos: segundos (número),
//          'cp1','cp2'... (passou a boia), 'board' (passageiro a bordo), 'near' (a 45 m
//          do destino), 'pulse' (primeiro pulso de gravidade), 'geyser' (gêiser perto),
//          'x:700' (passou da posição x).
// height:  altura do mundo em px (padrão 1000).
// travel:  viagem entre planetas (veja M7): gravidade e ar de cada planeta somem com a
//          altitude e no meio do caminho só resta o espaço.
// checkpoints: boias [x, y]. Passou da boia = tanque cheio; se bater, recomeça nela.
// ceiling: linha do teto de caverna [x, y]; ceilingTop: linha do topo da montanha (rocha entre as duas).
// geysers: [x, período s, atraso s]. Borbulham (aviso) e depois jogam a nave para cima.
// pulse:   pulsos de gravidade { period, warn, dur, mul } (mul = fração da gravidade).
// dark:    escuridão { max } (0..1), ou { max, from, to } para escurecer ao longo de x.
// crystals: cristais luminosos [x, tamanho] (só enfeite, mas iluminam no escuro).
// wreck:   nave caída { x, y, a } (enfeite).
// chapterEnd: tela de fim de capítulo na primeira vez que a missão é completada (credits = créditos rolando).
// route:   etapas [tipo, plataforma]: 'pickup' embarca, 'drop' desembarca (e salva o ponto), 'dest' termina.
// reactor: { after, time } contagem regressiva depois do embarque nº "after".
// falls:   pedras que caem [x, período, atraso] a partir de fallsTop.
// hulls:   cascos sólidos de naves. pads com float: true ficam presos ao casco (sem torre).
// aboard:  passageiro já a bordo desde o início. ending: cena final ('sinal', 'estrutura', 'resgate').
// =====================================================================

const SPEAKERS = {
  ONDINA: { name: 'ONDINA', role: 'despachante', color: '#7fc8ff' },
  DANTE:  { name: 'DANTE',  role: 'minerador',   color: '#ffb36b' },
  LUMA:   { name: 'DRA. LUMA', role: 'cientista', color: '#9df0b0' },
  NEO:    { name: 'NEO',    role: 'piloto',      color: '#ffffff' },
};

// Primeira vez que entra no Mapa
const INTRO_RADIO = [
  ['ONDINA', 'Bem-vindo à Rota Estelar, Neo. A rede de transporte caiu, ninguém sabe por quê, e as colônias estão isoladas.'],
  ['ONDINA', 'Sobraram naves pequenas como a sua. Velha, mas pousa onde cargueiro nenhum pousa.'],
  ['ONDINA', 'Primeira parada: Lua Ferrugem. Gravidade baixa, ótima pra pegar a mão.'],
];

const PLANETS = [
  {
    id: 'ferrugem',
    name: 'LUA FERRUGEM',
    blurb: 'Gravidade baixa, sem atmosfera.',
    gravityMul: 0.6,          // × CONFIG.gravity
    drag: 0,                  // sem atmosfera
    unlock: null,
    theme: {
      planet: ['#e0805a', '#7a2f1c'],                // cores do ícone no mapa
      skyTop: '#0b0606', skyBottom: '#2a1410', star: '#ffe3d0',
      groundTop: '#8a4a32', groundBottom: '#2a120c', edge: '#d98a62',
      rock: '#5a3328', rockEdge: '#a5654a',
    },
    missions: [
      {
        id: 'm1', title: 'Primeira entrega', type: 'entrega',
        hint: 'Segure ↑ para frear a queda',
        base: 60, starBonus: 20, par: 14, fuel: 20,
        width: 1300,
        terrain: [[0, 700], [200, 740], [400, 770], [560, 780], [720, 780], [900, 760], [1100, 720], [1300, 700]],
        rough: 10,
        pads: [{ id: 'mina', x: 640, w: 120, y: 780, label: 'MINA DO DANTE' }],
        start: { x: 560, y: 430 },
        dest: 'mina',
        radio: {
          before: [['ONDINA', 'Caixa de filtros de ar pro Dante. Ele espera há três semanas.']],
          after:  [['DANTE', 'Filtros! Achei que tinham esquecido da gente aqui em cima.']],
        },
      },
      {
        id: 'm2', title: 'Peças no vale', type: 'entrega',
        base: 80, starBonus: 25, par: 30, fuel: 35,
        width: 1700,
        terrain: [[0, 480], [120, 520], [380, 520], [480, 560], [620, 600], [720, 520], [780, 440], [820, 600],
                  [850, 860], [880, 880], [1000, 880], [1030, 860], [1060, 600], [1100, 420], [1250, 470],
                  [1450, 520], [1700, 480]],
        rough: 14,
        pads: [
          { id: 'base', x: 230, w: 100, y: 520, label: '' },
          { id: 'vale', x: 940, w: 110, y: 880, label: 'VALE' },
        ],
        rocks: [[640, 360, 40, 5], [940, 650, 26, 8]],
        start: { pad: 'base' },
        dest: 'vale',
        radio: {
          before: [
            ['DANTE', 'A broca quebrou de novo. As peças precisam chegar aqui no vale.'],
            ['DANTE', 'Cuidado com as paredes. O último piloto que tentou ainda está lá. Brincadeira. Acho.'],
          ],
          after: [['DANTE', 'Pousou bonito, Neo. Vou pedir sempre você.']],
        },
      },
      {
        id: 'm3', title: 'Carona do Dante', type: 'resgate',
        base: 100, starBonus: 30, par: 55, fuel: 50,
        width: 2400,
        terrain: [[0, 780], [150, 820], [320, 820], [420, 780], [560, 640], [640, 470], [700, 462], [780, 470],
                  [860, 600], [950, 700], [1050, 560], [1150, 300], [1250, 420], [1330, 350], [1420, 240],
                  [1520, 380], [1620, 560], [1750, 720], [1900, 800], [2100, 800], [2250, 760], [2400, 740]],
        rough: 14,
        pads: [
          { id: 'partida', x: 230, w: 100, y: 820, label: '' },
          { id: 'mina', x: 710, w: 100, y: 462, label: 'DANTE' },
          { id: 'base', x: 2000, w: 130, y: 800, label: 'BASE' },
        ],
        rocks: [[1000, 330, 40, 21]],
        start: { pad: 'partida' },
        pickup: 'mina', passenger: 'Dante',
        dest: 'base',
        radio: {
          before: [['DANTE', 'Tem um barulho estranho no rádio da mina. Preciso levar o gravador até a base.']],
          after: [
            ['ONDINA', 'Dante, isso aí é só estática.'],
            ['DANTE', 'Estática não repete o mesmo padrão a cada 40 segundos.'],
            ['ONDINA', '...Vou analisar. Neo, Vendaval está te esperando.'],
          ],
        },
      },
    ],
  },
  {
    id: 'vendaval',
    name: 'VENDAVAL',
    blurb: 'Atmosfera densa: o ar freia a nave e o vento empurra.',
    gravityMul: 1.2,
    drag: 0.3,                // 1/s — arrasto do ar (o vento age através dele)
    unlock: { planet: 'ferrugem', text: 'Complete a Lua Ferrugem' },
    theme: {
      planet: ['#8fe0b0', '#1f5a4a'],
      skyTop: '#06100c', skyBottom: '#17382c', star: '#d8ffe8',
      groundTop: '#3e5a48', groundBottom: '#101a14', edge: '#86c2a0',
      rock: '#2c3e36', rockEdge: '#6a9a84',
    },
    // wind: { speed } = vento constante (m/s, + para a direita)
    //       { calm, peak, period } = rajadas em ondas (m/s, m/s, s). dir: 1 direita, -1 esquerda.
    missions: [
      {
        id: 'm4', title: 'Remédios contra o vento', type: 'entrega',
        hint: 'O vento empurra para a direita: compense antes de descer',
        base: 120, starBonus: 35, par: 35, fuel: 40,
        width: 1800,
        terrain: [[0, 700], [150, 720], [320, 720], [450, 690], [600, 560], [720, 520], [840, 580], [980, 700],
                  [1150, 770], [1400, 770], [1600, 740], [1800, 700]],
        rough: 12,
        pads: [
          { id: 'hangar', x: 230, w: 100, y: 720, label: '' },
          { id: 'estacao', x: 1290, w: 110, y: 770, label: 'ESTAÇÃO' },
        ],
        pillars: [[1400, 1460, 380]],
        wind: { speed: 3 },
        start: { pad: 'hangar' },
        dest: 'estacao',
        radio: {
          before: [
            ['ONDINA', 'Vendaval tem atmosfera. Isso quer dizer ar freando a nave e vento empurrando.'],
            ['ONDINA', 'A Dra. Luma precisa de remédios na estação. Compense o vento antes de descer.'],
          ],
          after: [['LUMA', 'Chegou inteiro? Em Vendaval isso é raro. Obrigada.']],
        },
      },
      {
        id: 'm5', title: 'Antena no topo', type: 'entrega',
        hint: 'Rajadas em ondas: espere a calmaria e desça',
        base: 140, starBonus: 40, par: 40, fuel: 45,
        width: 1700,
        terrain: [[0, 760], [150, 770], [330, 770], [500, 740], [700, 700], [900, 760], [1100, 800], [1300, 780],
                  [1500, 740], [1700, 720]],
        rough: 12,
        pads: [
          { id: 'base', x: 240, w: 100, y: 770, label: '' },
          { id: 'antena', x: 1100, w: 70, y: 380, label: 'ANTENA' },
        ],
        rocks: [[760, 330, 38, 31]],
        wind: { calm: 0.5, peak: 7, period: 9, dir: 1 },
        start: { pad: 'base' },
        dest: 'antena',
        radio: {
          before: [
            ['LUMA', 'Minha antena precisa de uma peça nova. Fica no topo da torre.'],
            ['LUMA', 'As rajadas vêm em ondas. Espere a calmaria e desça.'],
          ],
          after: [['LUMA', 'Antena funcionando. E... captei uma coisa estranha.']],
        },
      },
      {
        id: 'm6', title: 'O sinal', type: 'resgate',
        hint: 'Rajadas fortes contra você: avance na calmaria',
        base: 170, starBonus: 45, par: 60, fuel: 60,
        width: 2400,
        terrain: [[0, 760], [150, 770], [300, 770], [420, 700], [520, 640], [600, 640], [700, 700], [850, 780],
                  [1000, 760], [1150, 700], [1300, 740], [1450, 620], [1550, 600], [1700, 700], [1850, 780],
                  [2100, 780], [2250, 750], [2400, 720]],
        rough: 12,
        pads: [
          { id: 'hangar', x: 210, w: 100, y: 770, label: '' },
          { id: 'posto', x: 560, w: 90, y: 640, label: 'POSTO DE CAMPO' },
          { id: 'estacao', x: 1980, w: 130, y: 780, label: 'ESTAÇÃO PRINCIPAL' },
        ],
        pillars: [[1220, 1270, 430]],
        rocks: [[1700, 380, 44, 41]],
        wind: { calm: 1, peak: 8, period: 8, dir: -1 },
        start: { pad: 'hangar' },
        pickup: 'posto', passenger: 'Dra. Luma',
        dest: 'estacao',
        masts: [[2090, 600]],     // antena da estação: [x, topo] (sólida)
        // Clímax: começa quando a passageira embarca.
        climax: {
          wind: { calm: 1.5, peak: 10, period: 7, dir: -1 },
          during: [               // [segundos após o embarque, QUEM, fala]
            [2.8, 'ONDINA', 'Neo, a tempestade está fechando. Você tem uma janela, não duas.'],
            [8.5, 'LUMA', 'O sinal está mais forte aqui. Atravessa a tempestade como se ela nem existisse.'],
            [14.5, 'NEO', 'Segura firme, doutora. A gente desce na calmaria.'],
          ],
          near: ['ONDINA', 'Estação à vista. Luzes de pouso acesas pra você.'],   // a menos de 45 m do destino
        },
        ending: 'sinal',          // cena final: feixe da antena
        chapterEnd: { kicker: 'FIM DO CAPÍTULO 1', title: 'Continua...',
          text: 'Coordenadas de um planeta abandonado há quarenta anos. O rádio está ligado, Neo.' },

        radio: {
          before: [
            ['LUMA', 'O sinal que o Dante gravou não vem de nenhuma colônia. Vem de um lugar onde ninguém mais vai.'],
            ['LUMA', 'Me leve até a estação principal. Preciso do computador grande.'],
          ],
          after: [
            ['LUMA', 'Não é aleatório. São coordenadas.'],
            ['ONDINA', 'Coordenadas de Eco. Um planeta abandonado há quarenta anos.'],
            ['LUMA', 'E tem mais: o sinal ficou forte na mesma semana em que a rede caiu.'],
            ['ONDINA', 'Neo, continue com as entregas. Mas fique de ouvido no rádio.'],
          ],
        },
      },
    ],
  },
  {
    id: 'eco',
    name: 'ECO',
    blurb: 'O planeta do sinal. Escuro, estranho, vivo.',
    gravityMul: 0.8,
    drag: 0.12,
    unlock: { planet: 'vendaval', text: 'Complete Vendaval' },
    theme: {
      planet: ['#c8a0ff', '#3a1f6a'],
      skyTop: '#07040f', skyBottom: '#24123a', star: '#efe0ff',
      groundTop: '#4a3570', groundBottom: '#140b22', edge: '#c09aff',
      rock: '#2b1f44', rockEdge: '#9478d8',
    },
    missions: [
      {
        id: 'm7', title: 'A travessia', type: 'entrega',
        hint: 'Suba até o espaço, siga as boias e freie antes de Eco',
        base: 200, starBonus: 50, par: 95, fuel: 60,
        width: 6400, height: 2600,
        terrain: [[0, 2300], [150, 2340], [420, 2350], [650, 2320], [900, 2240], [1100, 2190], [1300, 2250], [1440, 2300],
                  [1560, 3100], [4880, 3100], [5000, 2280], [5150, 2230], [5350, 2300], [5520, 2330], [5760, 2330],
                  [5950, 2300], [6150, 2260], [6400, 2240]],
        rough: 14,
        pads: [
          { id: 'hangar', x: 300, w: 100, y: 2350, label: 'VENDAVAL' },
          { id: 'clareira', x: 5640, w: 120, y: 2330, label: 'CLAREIRA' },
        ],
        // cinturão de asteroides
        rocks: [[2350, 1150, 46, 1], [2500, 1420, 38, 2], [2620, 1010, 55, 3], [2800, 1280, 42, 4], [2950, 1520, 50, 5],
                [3050, 1080, 36, 6], [3250, 1450, 58, 7], [3420, 1200, 40, 8], [3550, 980, 48, 9], [3600, 1600, 44, 10],
                [3780, 1330, 52, 11], [3950, 1100, 38, 12], [4100, 1480, 46, 13], [5200, 1900, 40, 14]],
        start: { pad: 'hangar' },
        dest: 'clareira',
        wind: { speed: 2.5 },
        travel: { from: 'vendaval', to: 'eco', leave: [1500, 2100], arrive: [4400, 5000], air: [1300, 2000], space: 0.03 },
        checkpoints: [[1750, 1250], [3150, 1270], [4650, 1300]],
        backdrop: [['vendaval', 300, 1300, 170, 0.22], ['eco', 5900, 900, 190, 0.1]],   // [planeta, x, y, raio, paralaxe]
        crystals: [[5300, 7], [5900, 9], [6050, 6]],
        radio: {
          before: [
            ['LUMA', 'Vamos a Eco. Desde que o posto avançado foi evacuado, ninguém pousa lá. Quarenta anos.'],
            ['ONDINA', 'Suba até sair do ar de Vendaval. Lá em cima não tem vento nem freio: tudo que você acelerar, vai ter que frear.'],
            ['ONDINA', 'Deixei boias no caminho. Se der errado, você recomeça na última.'],
          ],
          after: [
            ['NEO', 'Pousado em Eco. O chão... está vibrando.'],
            ['LUMA', 'Não é o chão, Neo. É o sinal. Ele vem daqui, de algum lugar embaixo de nós.'],
          ],
        },
        talk: [
          ['cp1', 'ONDINA', 'Fora da atmosfera. Daqui pra frente é inércia pura.'],
          ['cp2', 'NEO', 'Cinturão de pedras. Devagar e sempre.'],
          ['cp3', 'LUMA', 'A gravidade de Eco está te puxando. Freie antes de descer!'],
          ['near', 'ONDINA', 'Clareira marcada. Primeiro pouso em Eco em quarenta anos. Sem pressão.'],
        ],
      },
      {
        id: 'm8', title: 'A caverna que canta', type: 'entrega',
        hint: 'Gêiseres borbulham antes de soprar: passe entre as erupções',
        base: 220, starBonus: 55, par: 50, fuel: 50,
        width: 2400,
        terrain: [[0, 700], [380, 710], [600, 720], [760, 760], [900, 820], [1050, 860], [1200, 890], [1350, 900],
                  [1500, 890], [1650, 905], [1780, 930], [1980, 930], [2150, 900], [2400, 880]],
        rough: 10,
        ceiling: [[620, -200], [622, 570], [800, 610], [950, 690], [1080, 700], [1200, 620], [1350, 560], [1520, 590],
                  [1650, 680], [1780, 700], [2000, 690], [2200, 650], [2400, 640]],
        ceilingTop: [[620, 330], [760, 250], [900, 300], [1050, 190], [1200, 250], [1350, 170], [1500, 230],
                     [1650, 300], [1800, 240], [2000, 290], [2200, 270], [2400, 250]],
        pads: [
          { id: 'clareira', x: 220, w: 110, y: 700, label: 'CLAREIRA' },
          { id: 'camara', x: 1880, w: 100, y: 930, label: 'CÂMARA' },
        ],
        geysers: [[1250, 5.5, 0], [1440, 5.5, 2.2], [1620, 5.5, 3.8]],
        crystals: [[880, 5], [1060, 6], [1320, 8], [1540, 6], [1730, 5], [2050, 9], [2250, 6]],
        dark: { max: 0.82, from: 560, to: 860 },
        start: { pad: 'clareira' },
        dest: 'camara',
        radio: {
          before: [
            ['LUMA', 'O sinal ecoa numa caverna perto da clareira. Um sensor lá dentro me diz de onde ele vem.'],
            ['LUMA', 'Lá embaixo é escuro. Seu farol aponta pra onde a nave aponta.'],
          ],
          after: [
            ['LUMA', 'Sensor ligado. O sinal vem de mais fundo, de um vale ao norte. E o sensor... respondeu a ele.'],
            ['ONDINA', 'Neo, notícia ruim. O Dante pegou a nave da mina e veio atrás de você.'],
            ['ONDINA', 'Perdemos contato com ele há uma hora.'],
          ],
        },
        talk: [
          ['x:700', 'NEO', 'Escuro como a mina do Dante. Só que mais bonito.'],
          ['geyser', 'NEO', 'Opa! O chão está borbulhando.'],
          ['geyser', 'LUMA', 'Gêiser! Espere soprar. Depois passe.'],
          ['near', 'LUMA', 'Câmara à frente. Pouse bem no meio, por favor.'],
        ],
      },
      {
        id: 'm9', title: 'Noite em Eco', type: 'resgate',
        hint: 'Quando a gravidade pulsar, a nave fica leve: alivie o motor',
        base: 250, starBonus: 60, par: 70, fuel: 60,
        width: 2600,
        terrain: [[0, 760], [130, 770], [330, 770], [480, 720], [620, 600], [760, 680], [900, 780], [1050, 760],
                  [1180, 640], [1250, 600], [1360, 600], [1450, 680], [1600, 820], [1800, 860], [1950, 760],
                  [2100, 560], [2250, 620], [2400, 700], [2600, 680]],
        rough: 12,
        pads: [
          { id: 'clareira', x: 230, w: 110, y: 770, label: 'CLAREIRA' },
          { id: 'dante', x: 1305, w: 90, y: 600, label: 'DANTE' },
        ],
        pillars: [[960, 1000, 470], [1700, 1745, 520]],
        rocks: [[640, 380, 40, 51], [1500, 330, 44, 52]],
        crystals: [[520, 6], [800, 7], [1080, 5], [1480, 8], [1650, 6], [1880, 9], [2000, 6]],
        wreck: { x: 1385, y: 588, a: 0.9 },
        pulse: { period: 8, warn: 1.4, dur: 2.2, mul: 0.2 },
        dark: { max: 0.9 },
        start: { pad: 'clareira' },
        pickup: 'dante', passenger: 'Dante',
        dest: 'clareira',
        radio: {
          before: [
            ['ONDINA', 'A última mensagem do Dante veio do outro lado das colinas. E já anoiteceu.'],
            ['LUMA', 'Cuidado: a gravidade aqui pulsa no ritmo do sinal. Os cristais brilham antes.'],
          ],
          after: [
            ['DANTE', 'Lá no fundo do vale tem uma estrutura. Lisa, enorme. Não fomos nós que construímos.'],
            ['LUMA', 'E chegou um sinal novo, fraco, do limite do sistema. Logo depois que meu sensor respondeu.'],
            ['NEO', 'Então a rota continua.'],
          ],
        },
        talk: [
          ['pulse', 'NEO', 'A nave ficou leve! O que foi isso?'],
          ['pulse', 'LUMA', 'Pulso de gravidade. Alivie o motor e espere passar.'],
          ['board', 'DANTE', 'Neo! Eu sabia que você vinha. Achei uma coisa que você precisa ver.'],
          ['near', 'ONDINA', 'Clareira à vista. Traz esse teimoso pra casa.'],
        ],
        chapterEnd: { kicker: 'FIM DO CAPÍTULO 2', title: 'Continua...',
          text: 'Uma estrutura que nenhum humano construiu. Uma resposta vinda do limite do sistema. Falta pouco, Neo.' },
      },
      {
        id: 'm10', title: 'A estrutura', type: 'entrega',
        hint: 'Pedras caem das paredes: a poeira avisa onde',
        base: 280, starBonus: 65, par: 50, fuel: 60,
        width: 1800, height: 1800,
        terrain: [[0, 500], [150, 520], [330, 520], [420, 540], [470, 700], [500, 950], [520, 1250], [560, 1600],
                  [650, 1660], [900, 1680], [1200, 1670], [1300, 1640], [1360, 1300], [1400, 1000], [1440, 700],
                  [1500, 560], [1650, 540], [1800, 520]],
        rough: 14,
        pads: [
          { id: 'borda', x: 230, w: 110, y: 520, label: 'BORDA' },
          { id: 'estrutura', x: 950, w: 110, y: 1300, label: 'ESTRUTURA', style: 'monolith' },
        ],
        rocks: [[560, 860, 80, 71], [1350, 900, 85, 72], [950, 1020, 52, 73], [600, 1300, 50, 74], [1300, 1420, 55, 75]],
        falls: [[700, 4.5, 0], [1190, 4.5, 2.2], [840, 5.5, 1.0], [1080, 5.5, 3.5]],   // pedras que caem: [x, período, atraso]
        fallsTop: 380,                                                                  // de onde caem (y)
        fallsFromY: 640,                                                                // só caem com a nave abaixo desta altura
        crystals: [[300, 5], [1620, 6], [640, 7], [780, 6], [1130, 8], [1240, 6]],
        pulse: { period: 7, warn: 1.2, dur: 2.4, mul: 0.15 },
        dark: { max: 0.75, fromY: 650, toY: 1250 },
        start: { pad: 'borda' },
        aboard: true, passenger: 'Dra. Luma',     // a Luma já sai a bordo
        dest: 'estrutura',
        ending: 'estrutura',      // cena: a estrutura projeta a história
        holoLines: [              // falas durante a cena: [segundos, QUEM, fala]
          [1.2, 'LUMA', 'São eles. Os últimos de um povo antigo, escondidos no fundo de Eco.'],
          [4.6, 'LUMA', 'Uma arma deu errado. A energia dela ficou presa aqui e pulsa junto com o sinal.'],
          [8.0, 'LUMA', 'Uma nave escapou. Esta estrutura repete o pedido de socorro dela.'],
        ],
        radio: {
          before: [
            ['ONDINA', 'O Dante marcou onde viu a estrutura. Fundo do vale, num cânion onde a luz quase não chega.'],
            ['LUMA', 'Eu vou junto. Se aquilo guarda alguma resposta, preciso ver com meus olhos.'],
            ['DANTE', 'E fiquem de olho nas paredes. Elas desabam sozinhas.'],
          ],
          after: [
            ['ONDINA', 'Quarenta anos atrás, Eco enlouqueceu de um dia pro outro. O posto avançado foi evacuado sem saber por quê.'],
            ['LUMA', 'Agora sabemos. E a estrutura está chamando cada vez mais alto. Foi isso que derrubou a nossa rede.'],
            ['LUMA', 'A nave deles dormiu quarenta anos à deriva, no limite do sistema. Agora acordou. E sabe que alguém ouviu.'],
            ['NEO', 'Então vamos levar suprimentos. E trazer todo mundo pra casa.'],
          ],
        },
        talk: [
          ['y:700', 'NEO', 'Descendo. Segura firme, doutora.'],
          ['rock', 'DANTE', 'Pedra caindo! Olha pra cima, Neo!'],
          ['pulse', 'LUMA', 'Os pulsos estão mais fortes aqui embaixo.'],
          ['near', 'LUMA', 'Pouse em cima dela. Com cuidado.'],
        ],
      },
    ],
  },
  {
    id: 'deriva',
    name: 'NAVE À DERIVA',
    blurb: 'Limite do sistema. Sem ar e quase sem gravidade.',
    gravityMul: 0.03,
    drag: 0,
    unlock: { planet: 'eco', text: 'Complete Eco' },
    theme: {
      planet: ['#bff4ff', '#1f4a5a'],
      skyTop: '#010103', skyBottom: '#050a12', star: '#ffffff',
      groundTop: '#3a3a44', groundBottom: '#101014', edge: '#8a8a9a',
      rock: '#2e3440', rockEdge: '#7c8aa0',
    },
    missions: [
      {
        id: 'm11', title: 'O último pedido', type: 'resgate',
        hint: 'Duas viagens: doca de cima, depois o hangar (entrada pela popa)',
        base: 350, starBonus: 80, par: 180, fuel: 70,
        width: 3700, height: 1600, open: true,    // open: espaço aberto, sem paredões nas bordas
        terrain: [[0, 2300], [3700, 2300]], rough: 0,
        pads: [
          { id: 'cargueiro', x: 700, w: 140, y: 820, label: 'CARGUEIRO', float: true },
          { id: 'docaA', x: 2455, w: 110, y: 700, label: 'DOCA', float: true },
          { id: 'docaB', x: 2950, w: 90, y: 900, label: 'HANGAR', float: true },
        ],
        hulls: [   // cascos sólidos: { style: 'human' | 'alien', poly }
          { style: 'human', poly: [[560, 832], [840, 832], [900, 880], [840, 980], [560, 980], [500, 900]] },
          { style: 'alien', poly: [[2250, 782], [2330, 712], [2580, 712], [2650, 752], [3260, 752], [3330, 778], [3330, 782]] },
          { style: 'alien', poly: [[2230, 780], [2850, 780], [2850, 912], [3330, 912], [3290, 990], [2330, 1020], [2210, 920]] },
          { style: 'alien', poly: [[2140, 820], [2232, 790], [2232, 960], [2140, 935]] },
        ],
        rocks: [[1150, 700, 40, 61], [1300, 950, 55, 62], [1450, 620, 35, 63], [1600, 860, 50, 64], [1750, 1060, 38, 65],
                [1850, 720, 45, 66], [2000, 940, 40, 67], [3520, 640, 45, 68], [3480, 1080, 40, 69]],
        start: { pad: 'cargueiro' },
        passenger: 'a tripulação', passengerUp: 'TRIPULAÇÃO',
        boardText: 'Entregando suprimentos e embarcando... fique parado',
        route: [['pickup', 'docaA'], ['drop', 'cargueiro'], ['pickup', 'docaB'], ['dest', 'cargueiro']],
        reactor: { after: 2, time: 80 },   // depois do 2º embarque, o reator tem 80 s
        beings: true, sparks: true,
        ending: 'resgate',
        radio: {
          before: [
            ['ONDINA', 'Trouxe o cargueiro da estação até o limite do sistema. É o mais perto que ele chega.'],
            ['LUMA', 'Eles saíram da hibernação sem quase nada, e a nave está morrendo. Leve os suprimentos e traga todos para o cargueiro.'],
            ['ONDINA', 'Duas viagens. A doca de cima primeiro. O hangar de baixo só tem entrada pela popa.'],
          ],
          after: [
            ['LUMA', 'Eles disseram uma palavra só. Repetiram até eu entender.'],
            ['LUMA', 'Obrigado.'],
            ['ONDINA', 'A estrutura em Eco ficou em silêncio. E a rede de transporte acabou de voltar.'],
            ['ONDINA', 'Rota Estelar, aqui é a base. Todas as naves, voltem pra casa.'],
            ['NEO', 'Entendido, Ondina. Voltando pra casa.'],
          ],
        },
        talk: [
          ['board1', 'NEO', 'Eles estão a bordo. Estão... brilhando. Acho que é assim que eles sorriem.'],
          ['drop1', 'ONDINA', 'Primeiro grupo seguro. Falta o hangar de baixo: entrada pela popa.'],
          ['board2', 'ONDINA', 'O reator deles entrou em estado crítico! Oitenta segundos, Neo!'],
        ],
        chapterEnd: { kicker: 'FIM', title: 'Rota Estelar',
          text: 'Eco em silêncio, a rede de volta e os últimos de um povo antigo a salvo. Obrigado por jogar.',
          credits: [['Piloto', 'Neo'], ['Despachante', 'Ondina'], ['Minerador', 'Dante'], ['Cientista', 'Dra. Luma'],
                    ['Os sobreviventes', 'A tripulação da última nave'], ['Ideia, roteiro e direção', 'goodspace-br'],
                    ['Programação, arte e som', 'Claude'], ['Obrigado por jogar', 'Rota Estelar']] },
      },
    ],
  },
];

// Tema do espaço aberto (viagens)
const SPACE_THEME = {
  skyTop: '#010103', skyBottom: '#04050c', star: '#ffffff',
  groundTop: '#3a3a44', groundBottom: '#101014', edge: '#8a8a9a',
  rock: '#3a3640', rockEdge: '#8c8496',
};

// Tema do Modo Laboratório
const LAB_THEME = {
  skyTop: '#05060f', skyBottom: '#0e1330', star: '#cfd8ff',
  groundTop: '#3a3247', groundBottom: '#17141f', edge: '#8a7aa3',
  rock: '#3b3442', rockEdge: '#6d5f78',
};
