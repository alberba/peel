# Peel

MVP en `Astro + TypeScript + Tailwind` para analizar una Pull Request de GitHub y mostrar qué PRs previas parecen estar incluidas dentro de una release PR.

## Qué hace

- acepta una URL tipo `https://github.com/owner/repo/pull/123`
- obtiene base/head y commits de la PR
- consulta PRs asociadas a cada commit
- agrupa commits por PR de origen probable
- separa commits huérfanos y ambiguos
- muestra warnings sobre fiabilidad y limitaciones

## Stack

- `Astro` SSR sobre Node
- `Tailwind CSS`
- `TypeScript`
- integración manual con `GitHub OAuth`
- cache y sesiones en memoria para este MVP

## Variables de entorno

Usa `.env` con estos valores:

```bash
APP_URL=http://localhost:4321
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
```

### GitHub OAuth

Registra una OAuth App en GitHub con:

- Homepage URL: `http://localhost:4321`
- Authorization callback URL: `http://localhost:4321/api/auth/callback`

Para repos privados, el token OAuth del usuario debe tener acceso real al repositorio.

## Ejecutar

```bash
cd /home/albert/proyectos/peel
pnpm install
pnpm dev
```

Después abre `http://localhost:4321`.

## Rutas principales

- `/` landing + formulario
- `/owner/repo/pull/123` vista del análisis
- `/api/pr-analysis/owner/repo/123` salida JSON

## Limitaciones del MVP

- solo soporta `github.com`
- sesiones y cache en memoria, no Redis todavía
- la asociación commit -> PR es `best effort`
- squash merges, rebases, cherry-picks y promociones manuales pueden producir huérfanos o ambigüedad
