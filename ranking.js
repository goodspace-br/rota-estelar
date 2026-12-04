'use strict';
// =====================================================================
// Ranking mundial (Firestore via REST, sem SDK)
// Estrutura: boards/{missao_dificuldade}/scores/{id} = { n: nome, t: segundos }
// As regras do Firestore só permitem ler e criar (nunca alterar ou apagar).
// =====================================================================
const RANK = (() => {
  const PROJECT = 'rota-estelar-7a394';
  const KEY = 'AIzaSyCSG4pUMomvXJ8VJ_TrZ3tZWejMOSs5NAs';
  const DOCS = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents`;
  const SIZE = 10;
  const BAD = ['porra', 'caralho', 'merda', 'buceta', 'putaria', 'putinha', 'viado', 'cuzao', 'foder', 'fodase', 'piroca',
    'arrombad', 'fdp', 'vtnc', 'pqp', 'bosta', 'otario', 'cacete', 'xoxota', 'nazi', 'hitler', 'fuck', 'shit', 'bitch'];

  const board = (mid, diff) => `${mid}_${diff}`;

  async function call(url, body) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: ctl.signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(timer); }
  }

  // Top 10 de um quadro, do menor tempo para o maior.
  async function top(mid, diff) {
    const res = await call(`${DOCS}/boards/${board(mid, diff)}:runQuery?key=${KEY}`, {
      structuredQuery: { from: [{ collectionId: 'scores' }],
        orderBy: [{ field: { fieldPath: 't' }, direction: 'ASCENDING' }], limit: SIZE } });
    return res.filter(x => x.document).map(x => {
      const f = x.document.fields || {}, t = f.t || {};
      return { id: x.document.name.split('/').pop(), n: (f.n && f.n.stringValue) || '?',
        t: Number(t.doubleValue != null ? t.doubleValue : t.integerValue) };
    }).filter(e => isFinite(e.t));
  }

  // Grava um tempo e devolve o id do registro criado.
  async function submit(mid, diff, name, time) {
    const doc = await call(`${DOCS}/boards/${board(mid, diff)}/scores?key=${KEY}`, {
      fields: { n: { stringValue: name }, t: { doubleValue: Math.round(time * 100) / 100 } } });
    return doc.name.split('/').pop();
  }

  // Limpa o nome digitado; devolve '' se não servir.
  function cleanName(raw) {
    const n = String(raw || '').replace(/[^\p{L}\p{N} _.\-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (n.length < 2) return '';
    const flat = n.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    return BAD.some(w => flat.includes(w)) ? '' : n;
  }

  // Posição (1..10) que um tempo ocuparia; 0 se não entra no top 10.
  function placeOf(list, time) {
    const pos = list.filter(e => e.t <= time).length + 1;
    return pos <= SIZE ? pos : 0;
  }

  return { top, submit, cleanName, placeOf, SIZE };
})();
