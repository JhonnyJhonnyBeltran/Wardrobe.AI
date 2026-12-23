# Klozet — App Store Submission Package (v1.0)

> Documento maestro con todos los textos, respuestas de privacidad, clasificación por edad, suscripciones y notas de revisión listos para App Store Connect (`es.klozet.app`).

---

## 1. Información de la App (App Information)
- **Nombre:** `Klozet`
- **Subtítulo (ES, ≤30 chars):** `Tu armario digital con IA` *(25 chars)*
- **Subtítulo (EN, ≤30 chars):** `Your AI digital wardrobe` *(24 chars)*
- **Categoría principal:** `Estilo de vida` (*Lifestyle*)
- **Categoría secundaria:** `Compras` (*Shopping*)
- **URL de Política de privacidad:** `https://klozet.es/privacy`
- **URL de Soporte:** `https://klozet.es/contact`
- **URL de Marketing:** `https://klozet.es`
- **Copyright:** `© 2026 Klozet`

---

## 2. Ficha de Versión 1.0 (ES-ES)

### Texto promocional (≤170 chars)
`Digitaliza tu armario en segundos, combina tus outfits en el calendario con el clima real y pregúntale a Kloe qué ponerte hoy. Prueba Klozet Pro 3 días gratis.`

### Descripción
```
Klozet es tu armario digital inteligente. Haz fotos a tus prendas, elimina el fondo automáticamente y organiza toda tu ropa en un solo lugar.

QUÉ PUEDES HACER EN KLOZET
• Digitaliza tu armario: sube hasta 20 prendas a la vez desde tu cámara o galería. Recortamos el fondo y detectamos tipo, color y marca al instante.
• Crea outfits en el lienzo: combina tus prendas libremente para montar looks reales y guardarlos para cualquier ocasión.
• Calendario de looks y viajes: planifica qué te vas a poner cada día con previsión meteorológica en tiempo real, mantén tu racha diaria y organiza la maleta de tus viajes.
• Kloe, tu estilista con IA: pregúntale qué ponerte según el tiempo, tu silueta, tu colorimetría y las prendas que ya tienes en tu armario.
• Widgets para iPhone: mira tu outfit de hoy, tu racha y el tiempo de tu ciudad directamente en tu pantalla de inicio.
• Comunidad de estilo: descubre looks reales, guarda inspiración en carpetas y comparte tus outfits con quien tú quieras.

KLOZET PRO (OPCIONAL)
• Prueba gratuita de 3 días en el plan anual (24,99 €/año) o plan mensual (2,99 €/mes).
• Widgets personalizados de iPhone, hasta el máximo diario de conversaciones con Kloe, adjuntar prendas y posts guardados a Kloe y feed limpio sin anuncios.
• La suscripción se renueva automáticamente salvo que se cancele al menos 24 horas antes del final del periodo actual desde los Ajustes de tu cuenta de Apple.

Privacidad: https://klozet.es/privacy
Términos de uso: https://klozet.es/terms
```

### Palabras clave (≤100 chars, sin espacios tras coma)
`armario,outfits,ropa,moda,estilista,IA,combinar ropa,vestidor,look diario,calendario outfits,viaje` *(98 chars)*

---

## 3. Suscripciones In-App (App Store Connect → Suscripciones)
- **Grupo de suscripción:** `Klozet Pro`
- **Plan Anual:** `24,99 €/año` → **Añadir Oferta Introductoria: Prueba gratuita (Free Trial) de 3 días** en todos los países.
- **Plan Mensual:** `2,99 €/mes` (sin prueba gratuita o con oferta introductoria opcional).
- **Verificación:** ambos productos con nombre localizado, descripción, captura de revisión del paywall y estado **"Listo para enviar"** vinculados a la versión `1.0`.

---

## 4. Privacidad de la App (App Privacy Nutrition Labels)
- **¿Recopilas datos?** Sí.
- **Datos vinculados al usuario (Linked to User, NO Tracking):**
  1. **Información de contacto:** Dirección de correo electrónico (Funcionalidad de la app / Cuenta).
  2. **Contenido del usuario:** Fotos o vídeos (prendas, outfits y publicaciones — Funcionalidad de la app).
  3. **Ubicación:** Ubicación aproximada (Clima local en calendario y widget — Funcionalidad de la app).
  4. **Identificadores:** ID de usuario (Autenticación y sincronización de cuenta).
  5. **Compras:** Historial de compras (Validación de suscripción Klozet Pro vía Apple/RevenueCat).
- **Tracking publicitario:** **No** (no se usa IDFA ni se rastrea entre apps/webs de terceros).

---

## 5. Clasificación por Edades (Age Rating)
- Violencia / Contenido sexual / Apuestas / Drogas: **Ninguno**.
- Acceso web sin restricciones: **No**.
- Contenido generado por usuarios (social feed con reporte y bloqueo): marcar según corresponda → resultado esperado **12+**.

---

## 6. Información de Revisión (App Review Information)
- **Inicio de sesión requerido:** Sí (crear/asignar cuenta demo con prendas y outfits ya subidos).
- **Notas para el revisor de Apple (copiar tal cual):**
```
Hello App Review Team,

Thank you for reviewing Klozet!
- Authentication: Supports Sign in with Apple, Google Sign-In, and Email/Password. Full in-app permanent account deletion is available in Profile → Settings → Security → Delete Account.
- Subscriptions: Klozet Pro uses Apple In-App Purchases managed via RevenueCat, including a 3-day free trial on the Annual plan and a Restore Purchases button in the paywall and Settings.
- User-Generated Content (UGC) Moderation: Users can report any post (immediately hides the post and notifies moderation at klozet.enterprise@gmail.com) and block/unblock any user (managed in Profile → Settings → Blocked Users).
- Location & Camera: Camera/Photos are used to digitize clothing items into the user's wardrobe. Location is optional and requested only once during onboarding (or manually in Calendar) to show local weather forecasts for daily outfits.
- Widgets: Includes an iOS Home Screen Widget (KlozetTodayWidget) synced via App Group `group.es.klozet.app`.

Best regards,
Klozet Team
```
