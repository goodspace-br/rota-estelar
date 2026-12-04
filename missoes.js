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
// =====================================================================

const SPEAKERS = {
  ONDINA: { name: 'ONDINA', role: 'despachante', color: '#7fc8ff' },
  DANTE:  { name: 'DANTE',  role: 'minerador',   color: '#ffb36b' },
  LUMA:   { name: 'DRA. LUMA', role: 'cientista', color: '#9df0b0' },
  NEO:    { name: 'NEO',    role: 'piloto',      color: '#ffffff' },
};

// Primeira vez que entra no Mapa
const INTRO_RADIO = [
  ['ONDINA', 'Bem-vindo à Rota Estelar, Neo. A rede de transporte caiu e as colônias estão isoladas.'],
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
            [8.5, 'LUMA', 'O sinal ficou mais forte. Parece que está... respondendo à tempestade.'],
            [14.5, 'NEO', 'Segura firme, doutora. A gente desce na calmaria.'],
          ],
          near: ['ONDINA', 'Estação à vista. Luzes de pouso acesas pra você.'],   // a menos de 45 m do destino
        },
        ending: 'sinal',          // cena final: feixe da antena

        radio: {
          before: [
            ['LUMA', 'O sinal que o Dante gravou não vem de nenhuma colônia. Vem de fora do mapa.'],
            ['LUMA', 'Me leve até a estação principal. Preciso do computador grande.'],
          ],
          after: [
            ['LUMA', 'Não é aleatório. São coordenadas.'],
            ['ONDINA', 'Coordenadas de um lugar que não existe nos nossos mapas.'],
            ['ONDINA', 'Neo, continue com as entregas. Mas fique de ouvido no rádio.'],
          ],
        },
      },
    ],
  },
];

// Tema do Modo Laboratório
const LAB_THEME = {
  skyTop: '#05060f', skyBottom: '#0e1330', star: '#cfd8ff',
  groundTop: '#3a3247', groundBottom: '#17141f', edge: '#8a7aa3',
  rock: '#3b3442', rockEdge: '#6d5f78',
};
