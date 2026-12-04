# Rota Estelar

Jogo de nave e pouso no navegador, em português. Pilote o **Neo** em entregas e resgates pela Lua Ferrugem, Vendaval e Eco, siga um sinal misterioso e salve os últimos sobreviventes de um povo antigo.

**Jogar:** https://goodspace-br.github.io/rota-estelar/

- 11 missões em 4 lugares, com história, rádio e final com créditos
- Física de verdade: gravidade, inércia, vento, espaço sem gravidade, suspensão nas pernas da nave
- Funciona no PC (setas/WASD) e no celular (botões na tela)
- Garagem com melhorias, 3 níveis de dificuldade e Modo Laboratório para ajustar a física

## Como rodar

Não precisa de build: abra `index.html` no navegador (ou publique a pasta no GitHub Pages).

## Arquivos

| Arquivo | O que tem |
|---|---|
| `index.html` | Telas e estilo |
| `config.js` | Física (CONFIG), dificuldades, melhorias, economia |
| `missoes.js` | Planetas, missões e falas do rádio — só dados, fácil de editar |
| `fisica.js` | Mundo, nave, pernas, colisões, partículas |
| `render.js` | Câmera e desenho |
| `audio.js` | Motor, efeitos e trilha (Web Audio) |
| `jogo.js` | Fluxo das missões, HUD, save, loop principal |
| `GDD.md` | Documento de design e história |
