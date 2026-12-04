# O Último Golpe — cena de luta em animação 3D

Vídeo vertical 1080×1920, 30 fps (renderizado a 60 fps com motion blur), ~34 s, 3 rounds, com áudio: **[o_ultimo_golpe.mp4](o_ultimo_golpe.mp4)**

Tudo é gerado por código, sem modelos 3D prontos e sem IA de vídeo:

| Parte | Arquivo | O que faz |
|---|---|---|
| Motor de keyframes | `src/anim.js` | Interpolação cúbica monotônica por parâmetro, easings, arco automático de passo dos pés e *time warp* (hit-stop e câmera lenta) |
| Rig dos lutadores | `src/fighter.js` | Tronco hierárquico (pelve → abdômen → peito → pescoço → cabeça) e **IK analítica de 2 ossos** em braços e pernas, além de pés, punhos, faixa e bandana com balanço |
| Coreografia | `src/rounds.js`, `src/choreo.js` | Intro, Round 1, Round 2 e round final. Todos os pontos de contato (soco × abdômen, chute × cotovelo, canela × coxa, calcanhar × guarda) são **calculados a partir da pose real do oponente** |
| Linha do tempo | `src/story.js` | Junta os rounds, cartelas, placar, hit-stops e câmeras lentas numa única linha do tempo |
| Cena | `src/main.js` | Arena (tatame, arquibancada com público, faixas, treliça de luz, feixes volumétricos, poeira), luzes com sombras, câmeras que acompanham a luta (relativas aos lutadores), tela dividida de apresentação, tremor e câmera na mão, partículas, anéis de impacto, rastros, flashes da torcida, bloom, gradação de cor e grafismos de transmissão (placar, cartelas de round, IPPON) |
| Renderização | `render.mjs` | Chromium headless (Playwright) renderiza cada quadro de forma determinística |
| Som | `audio.py` | Síntese procedural: passos, deslocamentos de ar, bloqueio, chute, queda, *breakfall*, torcida, tambores, drone e riser, com reverb de arena. Os eventos são exportados da própria coreografia |

## Roteiro
- **0–5 s · Apresentação.** Tela dividida com os rostos (Léo “O Furacão” × Davi “A Técnica”), cumprimento e entrada em guarda num plano de grua com o título.
- **Round 1.** Léo ataca com jab, direto e gancho. Davi desvia o jab com a mão, esquiva do direto, passa por baixo do gancho e responde com um soco no abdômen (**+1 Davi**). Léo devolve com um chute frontal que empurra Davi para trás (**+1 Léo**). Os dois circulam e Léo provoca.
- **Round 2.** Davi finta, o jab é aparado, e ele entra com um chute circular no corpo, defendido no cotovelo. Léo tenta um *backfist* giratório (câmera lenta), Davi se abaixa e acerta um chute baixo na coxa (**+1 Davi**). Léo sacode a perna.
- **Round final.** Léo bloqueia o chute circular de Davi com o antebraço. Davi responde com um chute giratório em câmera lenta na guarda de Léo, que perde o equilíbrio e cai no tatame com *ukemi*: **IPPON**. Close no rosto de Davi, corte para preto e cartela de vencedor.

## Reproduzir / renderizar de novo
```bash
npm install                     # three + playwright
npx http-server . # ou qualquer servidor estático → abra index.html (versão interativa em tempo real)
node render.mjs --out frames --w 1080 --h 1920 --fps 60 --workers 3 --dump 1
python3 audio.py frames/events.json frames/meta.json audio.wav
# 60 fps -> 30 fps com motion blur (média de pares de quadros)
ffmpeg -framerate 60 -i frames/f_%05d.jpg -i audio.wav -vf "tmix=frames=2,select='not(mod(n\,2))'" -r 30 \
  -c:v libx264 -crf 22 -tune grain -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest o_ultimo_golpe.mp4
```
