# O Último Golpe — cena de luta em animação 3D

Vídeo vertical 1080×1920, 30 fps, 12 s, com áudio: **[o_ultimo_golpe.mp4](o_ultimo_golpe.mp4)**

Tudo é gerado por código, sem modelos 3D prontos e sem IA de vídeo:

| Parte | Arquivo | O que faz |
|---|---|---|
| Motor de keyframes | `src/anim.js` | Interpolação cúbica monotônica por parâmetro, easings, arco automático de passo dos pés e *time warp* (hit-stop e câmera lenta) |
| Rig dos lutadores | `src/fighter.js` | Tronco hierárquico (pelve → abdômen → peito → pescoço → cabeça) e **IK analítica de 2 ossos** em braços e pernas, além de pés, punhos, faixa e bandana com balanço |
| Coreografia | `src/choreo.js` | Poses-chave dos 12 s. Os pontos de contato (canela × antebraço, calcanhar × guarda) são **calculados a partir da pose real do oponente** |
| Cena | `src/main.js` | Arena (tatame, arquibancada com público, faixas, treliça de luz, feixes volumétricos, poeira), luzes com sombras, câmera cinematográfica com cortes, tremor e câmera na mão, partículas, anéis de impacto, rastros, bloom, gradação de cor e título |
| Renderização | `render.mjs` | Chromium headless (Playwright) renderiza cada quadro de forma determinística |
| Som | `audio.py` | Síntese procedural: passos, deslocamentos de ar, bloqueio, chute, queda, *breakfall*, torcida, tambores, drone e riser, com reverb de arena. Os eventos são exportados da própria coreografia |

## Coreografia
- **0–2 s** Os lutadores entram em guarda. Travelling lateral e título.
- **2–4 s** Léo avança com um direto de direita. Davi esquiva lateralmente e recompõe a guarda.
- **4–7 s** Léo aplica um chute circular. Davi bloqueia com o antebraço (hit-stop) e recua um passo.
- **7–10 s** Davi gira e acerta um chute giratório para trás (em câmera lenta) na guarda de Léo, que tropeça e perde o equilíbrio.
- **10–12 s** Léo cai no tatame com rolamento e batida de *ukemi*. Davi volta à guarda. Close lento no rosto e corte para preto.

## Reproduzir / renderizar de novo
```bash
npm install                     # three + playwright
npx http-server . # ou qualquer servidor estático → abra index.html (versão interativa em tempo real)
node render.mjs --out frames --w 1080 --h 1920 --workers 3 --dump 1
python3 audio.py frames/events.json audio.wav
ffmpeg -framerate 30 -i frames/f_%04d.jpg -i audio.wav -c:v libx264 -crf 17 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest o_ultimo_golpe.mp4
```
