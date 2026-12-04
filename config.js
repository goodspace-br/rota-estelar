'use strict';
// =====================================================================
// CONFIG — constantes de voo. Unidades: metros (1 m = pxPerMeter px).
// O botão "Copiar valores" (Modo Laboratório) gera este objeto com os valores atuais.
// Gravidade, empuxo e limites das missões são DERIVADOS daqui (planeta, dificuldade e
// upgrades multiplicam estes valores), então o que você ajusta no Laboratório vale no jogo.
// =====================================================================
const CONFIG = {
  // Física
  gravity: 6.0,            // m/s² para baixo (referência; cada planeta multiplica)
  thrust: 14.0,            // m/s² — propulsor principal
  lateralThrust: 5.0,      // m/s² — empuxo lateral (esquema B)
  rotationSpeed: 200,      // °/s — velocidade máxima de giro (esquema A)
  angularInertia: 0.12,    // s — tempo para o giro responder (0 = instantâneo)
  autoLevelSpeed: 6.0,     // 1/s — rapidez com que o esquema B endireita a nave
  momentInertia: 0.9,      // m² — inércia de giro do corpo (por unidade de massa)

  // Amortecedores (cada perna é uma mola-amortecedor)
  suspensionK: 25,         // 1/s² — rigidez da mola (aceleração por metro comprimido)
  suspensionC: 4,          // 1/s  — amortecimento (aceleração por m/s de compressão)
  legTravel: 0.6,          // m — curso da perna antes do batente
  legFriction: 0.8,        // atrito do pé com o chão
  settleSpeed: 0.3,        // m/s — abaixo disso a nave conta como parada
  settleTime: 0.4,         // s — tempo parada nas duas pernas para validar o pouso

  // Limites de pouso (dificuldade PILOTO; as outras multiplicam)
  landMaxVy: 2.5,          // m/s vertical
  landMaxVx: 1.5,          // m/s horizontal
  landMaxAngle: 10,        // graus
  ratingPerfect: 0.35,     // fração do limite abaixo da qual o pouso é PERFEITO
  ratingGood: 0.7,         // ... abaixo da qual é BOM (acima: DURO)

  // Missões
  boardTime: 2.0,          // s parado na plataforma para o passageiro embarcar
  passengerMass: 0.15,     // massa extra do passageiro (1 = nave vazia)
  lightHitSpeed: 6.0,      // m/s — batida até essa velocidade é "leve" (TRANQUILO aguenta)

  // Mundo / simulação
  physicsHz: 60,
  pxPerMeter: 10,
  worldWidth: 2600,        // px — largura do cenário do Laboratório
  worldHeight: 1000,       // px
  terrainSeed: 7,

  // Câmera
  viewHeight: 600,         // px de mundo visíveis na vertical
  minZoom: 0.8,            // px de tela (CSS) por px de mundo, no mínimo — evita nave minúscula no celular
  cameraFollow: 4.0,       // 1/s — suavidade de seguir a nave
  cameraLookAhead: 0.35,   // s — antecipação na direção da velocidade
  shakeMax: 16,            // px — tremor máximo na explosão
  shakeDecay: 1.6,         // 1/s

  // Consumo (unidades = segundos de propulsor principal)
  fuelRate: 1.0,           // unidades/s no propulsor principal
  lateralFuelRate: 0.35,   // unidades/s em cada lateral

  // Som
  volume: 0.35,            // efeitos
  musicVolume: 0.22,       // música
};
const DEFAULTS = { ...CONFIG };

// Sliders do painel de ajuste: [chave, rótulo, min, max, passo, unidade]
const TUNABLES = [
  ['sec', 'Física'],
  ['gravity',        'Gravidade',            0.5, 20,  0.1,  'm/s²'],
  ['thrust',         'Força do propulsor',   1,   40,  0.1,  'm/s²'],
  ['lateralThrust',  'Empuxo lateral (B)',   0,   20,  0.1,  'm/s²'],
  ['rotationSpeed',  'Velocidade de rotação (A)', 30, 500, 5, '°/s'],
  ['angularInertia', 'Inércia angular (A)',  0,   1,   0.01, 's'],
  ['sec', 'Amortecedores'],
  ['suspensionK',    'Rigidez da mola (k)',  5,   150, 1,    '1/s²'],
  ['suspensionC',    'Amortecimento (c)',    0,   30,  0.5,  '1/s'],
  ['sec', 'Limites de pouso'],
  ['landMaxVy',      'Vel. vertical máx.',   0.5, 10,  0.1,  'm/s'],
  ['landMaxVx',      'Vel. horizontal máx.', 0.5, 10,  0.1,  'm/s'],
  ['landMaxAngle',   'Ângulo máx.',          1,   45,  1,    '°'],
];

// =====================================================================
// Dificuldade — trocável a qualquer momento, sem perder progresso.
// =====================================================================
const DIFFICULTY = {
  tranquilo: { name: 'TRANQUILO', desc: 'Limites folgados, combustível infinito, casco aguenta 2 batidas leves.',
    limitMul: 1.6, fuelMul: Infinity, hullHits: 2, creditMul: 1.0 },
  piloto:    { name: 'PILOTO', desc: 'Limites normais, combustível generoso.',
    limitMul: 1.0, fuelMul: 1.0, hullHits: 0, creditMul: 1.0 },
  veterano:  { name: 'VETERANO', desc: 'Limites rígidos, combustível justo, +50% de créditos.',
    limitMul: 0.7, fuelMul: 0.6, hullHits: 0, creditMul: 1.5 },
};

// =====================================================================
// Garagem — upgrades (3 níveis cada). Efeitos são frações por nível.
// =====================================================================
const UPGRADES = {
  motor: {
    name: 'MOTOR', desc: 'Mais empuxo. Um pouco mais pesado.',
    costs: [260, 480, 760],
    thrustPerLevel: 0.18,   // +18% de empuxo por nível
    massPerLevel: 0.04,     // +4% de massa por nível
  },
  amortecedores: {
    name: 'AMORTECEDORES', desc: 'Suspensão melhor e limites de pouso mais folgados.',
    costs: [220, 420, 680],
    limitsPerLevel: 0.12,   // +12% nos limites de pouso
    dampingPerLevel: 0.25,  // +25% de amortecimento
    travelPerLevel: 0.15,   // +15% de curso da perna
  },
};

// Créditos: repetir missão paga estrelas novas + esta fração do valor-base.
const REPLAY_BASE_FRACTION = 0.2;
