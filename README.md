# ✨ Advent of Vibe Coding 🎄🤖

El calendario de adviento del **slop**. Cada día de diciembre se revela una temática, la comunidad sube el slop más slop posible, una IA gratuita lo juzga y se arma un ranking.

Todo corre sobre GitHub, sin servidores:

| Pieza | Cómo funciona |
|---|---|
| Entregas | Issues con el formulario `🎄 Subir mi slop del día` (`.github/ISSUE_TEMPLATE/entrega.yml`). |
| Validación | `scripts/entrega.mjs` (workflow **Entrega**): asigna el día según la hora de Argentina, cierra duplicados (1 por persona por día), entregas fuera de fecha y usuarios baneados. |
| Juez | `scripts/juez.mjs` (workflow **Juez**, todos los días 00:15 ART): anonimiza las entregas, las manda a un modelo gratis (Groq por defecto) y comenta el veredicto en cada issue. |
| Sitio | `docs/` publicado en GitHub Pages. Lee `docs/data/estado.json`, que genera `scripts/build.mjs`. |

## Puesta en marcha

1. Hacé el repo **público** (Settings → General → Danger Zone → Change visibility).
2. Activá Pages: Settings → Pages → Source: **GitHub Actions**.
3. Creá una API key gratis en <https://console.groq.com/keys> y guardala como secreto `LLM_API_KEY` (Settings → Secrets and variables → Actions → New repository secret).
4. Corré a mano **Actions → Publicar sitio → Run workflow** para el primer deploy.
5. Compartí el link del sitio (`https://<usuario>.github.io/advent-of-vibe-coding/`).

### Cambiar de modelo

El juez usa cualquier API compatible con OpenAI. Para cambiarlo sin tocar código, creá variables del repo (Settings → Secrets and variables → Actions → Variables):

- `LLM_BASE_URL`: por ejemplo `https://openrouter.ai/api/v1` o `https://generativelanguage.googleapis.com/v1beta/openai`
- `LLM_MODEL`: por ejemplo `qwen/qwen3.8-27b:free` (OpenRouter) o `gemini-2.5-flash` (Gemini)

y poné la key de ese proveedor en `LLM_API_KEY`.

## Moderación

- **Descalificar una entrega**: ponele la etiqueta `descalificada` (o `spam`). Si el día ya fue juzgado, volvé a correr el juez para ese día con *rejuzgar* activado.
- **Banear a alguien**: agregá su usuario a `baneados` en `config.json`. Además podés bloquearle desde GitHub (Settings → Moderation → Blocked users) para que no pueda abrir issues.
- **Juzgar o re-juzgar un día a mano**: Actions → Juez → Run workflow, con el número de día.
- **Límites de interacción**: si hay un ataque de spam, Settings → Moderation → Interaction limits.
- El juez ya pone 0 a quien intente manipularlo y a contenido inapropiado.

## Desarrollo

```bash
GITHUB_TOKEN=... GITHUB_REPOSITORY=usuario/repo node scripts/build.mjs   # regenera docs/data/estado.json
GITHUB_TOKEN=... GITHUB_REPOSITORY=usuario/repo LLM_API_KEY=... DIA=4 node scripts/juez.mjs
```

Las temáticas están en `data/temas.json` y la configuración (puntos, zona horaria, baneos) en `config.json`.
