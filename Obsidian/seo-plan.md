# Plan SEO Técnico, On-Page y GEO — Klozet (`https://klozet.es`)

Fecha: 2026-12-25

## 1. Cambios Aplicados en Código

### Técnico & Indexación
- **Canonical leak resuelto** (`app/layout.tsx` + `app/(public)/page.tsx`): eliminado `alternates.canonical: "/"` del root layout y movido exclusivamente a `/`. Cada ruta pública define su propio canonical.
- **Landing `/` SSR crawlable** (`app/(public)/page.tsx` + `components/landing/LandingPageClient.tsx`): convertida en Server Component con metadata dedicada y bloque semántico `sr-only` con el copy real de los 5 slides y enlaces internos a `/trends`, `/about`, `/contact`, `/terms`, `/privacy`, `/cookies`.
- **Blindaje `noindex` en rutas privadas y de acceso**: añadido `robots: { index: false, follow: false }` en `app/(app)/layout.tsx`, `app/(public)/auth/layout.tsx` y `app/(public)/onboarding/layout.tsx`.
- **`robots.txt` completo** (`app/robots.ts`): añadidos `/feed`, `/feed/*`, `/search`, `/search/*`, `/widgets`, `/outfit/*`, `/post/*`, `/admin` a `privateDisallowed`.
- **Sitemap estable** (`app/sitemap.ts`): fechas `lastModified` deterministas (sin `new Date()` por petición).
- **Redirección `www` → apex y caché** (`next.config.ts`): 301 permanente de `www.klozet.es` a `klozet.es` y `Cache-Control` optimizado en `/llms.txt` y `/llms-full.txt`.
- **Caché CDN en `middleware.ts`**: omitido `Set-Cookie: klozet_language` en bots y páginas editoriales (`/trends`, `/about`, `/contact`, `/terms`, `/privacy`, `/cookies`) para no romper el cacheo de borde en Vercel.
- **Accesibilidad / Mobile SEO**: corregido `viewport` en `app/layout.tsx` (`userScalable: true`, `maximumScale: 5`) para no bloquear pinch-to-zoom en Lighthouse.

### Rich Snippets, OG & Schemas
- **Imagen Open Graph real `1200×630`**: generada `public/og-image.png` y aplicada en `app/layout.tsx`, `/`, `/trends`, `/about`, `/contact`, `/terms`, `/privacy`, `/cookies` (con Twitter `summary_large_image`).
- **Compliance de JSON-LD** (`app/layout.tsx`): eliminado `aggregateRating` inventado (riesgo de penalización manual), eliminado `FAQPage` global no visible, eliminado `SearchAction` roto hacia `/search` (detrás de login), y dejado grafo limpio `SoftwareApplication` + `Organization` (con `contactPoint`) + `WebSite`.
- **Schemas por plantilla**: `CollectionPage` + `BreadcrumbList` en `/trends`, `Article` enriquecido (`wordCount`, `articleSection`, `inLanguage`, `isAccessibleForFree`) + `BreadcrumbList` en `/trends/[slug]`, `AboutPage` en `/about`, `ContactPage` en `/contact`.

### On-Page, `/trends` y GEO (AI Search)
- **Títulos duplicados corregidos**: eliminado el doble `| Klozet | Klozet` en `/trends` y `/trends/[slug]`.
- **Distribución de PageRank interno**: `relatedArticles` en `/trends/[slug]` ahora rota de forma determinista por índice para repartir enlaces internos entre los 10 artículos.
- **CTAs sin desperdicio de crawl budget**: enlaces a `/closet/kloe` (bloqueado en `robots.txt`) en `/trends` y `/trends/[slug]` sustituidos por `/auth` con `rel="nofollow"`.
- **GEO (`public/llms.txt` y `public/llms-full.txt`)**: actualizados con los 10 artículos completos, resumen en inglés y planes actuales (`Free` / `Pro`).

## 2. Siguientes Pasos Externos (Recomendados)
1. **Google Search Console**: verificar propiedad de dominio `klozet.es` (DNS TXT) y enviar `https://klozet.es/sitemap.xml`.
2. **Bing Webmaster Tools**: importar desde GSC para alimentar citas en Microsoft Copilot y ChatGPT Search.
3. **Rich Results Test**: validar `https://klozet.es` y un artículo de `/trends/` tras el despliegue en Vercel.
4. **Contenido continuo**: publicar 2 guías nuevas al mes en `lib/trends/articlesData.ts` atacando búsquedas long-tail ("app para organizar armario gratis", "estilista ia ropa", "como combinar prendas que ya tengo").
