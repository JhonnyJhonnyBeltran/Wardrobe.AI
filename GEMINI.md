# Wardrobe.AI (Klozet) - Reglas de Proyecto y Diseño

## 🛡️ Regla de Preservación Estricta (NO romper lo que ya funciona)

**Lo que ya funciona NO se toca ni se modifica al editar otras funcionalidades, salvo que el usuario lo pida explícitamente.**
- Toda edición debe ser estrictamente quirúrgica sobre el problema o mejora solicitada.
- Prohibido refactorizar, renombrar, eliminar o alterar componentes, estilos, lógica o flujos que ya funcionan correctamente fuera del alcance exacto de la petición.

## ⚠️ Manual de Marca Irrebatible (prioridad máxima)

Antes de cualquier UI: leer `Obsidian/brand_kit.md` y `.agents/rules/klozet-brand.md`. Concepto: **"un juguete dentro de un iPhone"** — logo bubble rosa con ojos + interfaz Apple blanca/negra translúcida. Rosa `#FF66C4` ≤10%, logo siempre PNG oficial, Inter 400–700, todo en pastilla/redondeado, vidrio `.apple-glass-bar`. Prohibido: degradados, morado, `font-black`, MAYÚSCULAS monumentales, serif, badges de IA, "quiet luxury". Las skills de abajo se aplican DENTRO de esta identidad, nunca para sustituirla.

## Estándares Obligatorios de Frontend y UI (Impeccable & Taste-Skill)

En este proyecto (Klozet), todo desarrollo, componente o pantalla debe seguir estrictamente las directrices de las skills configuradas en `.agents/skills/`:

1. **`impeccable`**:
   - Respetar el suelo artesanal de calidad (`craft-floor.md`).
   - Cuidar la consistencia de espaciado, tipografía, microinteracciones y estados (empty states, skeletons de carga, mensajes de error elegantes).
   - Mantener accesibilidad y adaptabilidad perfecta a resoluciones móviles y de escritorio.

2. **`taste-skill`**:
   - Tolerancia cero a clichés de IA ("AI slop"): sin badges o pastillas innecesarias tipo "IA personal", sin tres tarjetas repetitivas, sin gradientes borrosos ni sombras blandas desmesuradas.
   - Enfoque editorial y de moda: tipografía con identidad, fotografía de alta calidad y paletas coherentes con la identidad de Klozet.

3. **`apple-design`**:
   - Directrices Apple Human Interface Guidelines (HIG) para experiencia premium de app móvil.
   - Microinteracciones naturales, áreas de toque de 44x44pt mínimo, tipografía cuidada, materiales de vidrio translúcido y transiciones sin fricción.

4. **`ux-motion`**:
   - 20 principios de animación aplicados a modales, botones, drawers y widgets:
   - Modales y menús con origen de apertura desde el elemento pulsado (*origin awareness*).
   - Botones con rebote y deformación física elástica (*squash & stretch*, scaleX 1.1 / scaleY 0.9, 80-150ms).
   - Entradas en cascada (*stagger* 30-60ms) y feedback inmediato en <100ms (*Doherty threshold*).
   - Cierres veloces (*fast closing* 100-150ms) y animaciones interrumpibles.

5. **Flujo de Trabajo:**
   - Consultar siempre `./Obsidian/contexto.md` antes de cualquier modificación.
   - Probar que compila correctamente (`npm run build`) antes de cualquier commit.
   - Realizar commits descriptivos tras validación exitosa.

## Prohibición de Texto Repetitivo y Pills Banales
- Prohibido cualquier texto redundante o repetido en cards, listas o pantallas contiguas.
- Prohibidas las pastillas (`pills`), chips o badges con textos o iconos banales (ej. etiquetas decorativas vacías o adornos artificiales).
- Las pastillas se reservan exclusivamente para estados funcionales y reales (ej. estados de publicación, filtros activos con propósito claro o estados de cuenta).

## Disparador Obligatorio: "Mejora la UX" / "Ejora la UX"
- Ante órdenes como "mejora la ux", "ejora la ux", "optimiza la ux" o "mejora la experiencia":
  * Activar inmediatamente `ux-motion` y aplicar sus 20 principios a modales, botones, widgets y vistas interactivas.
  * Eliminar implacablemente textos repetitivos y toda pastilla o badge banal.
  * Comprobar que modales y menús crezcan desde el punto de click (`origin awareness`), los botones reboten elásticamente y los cierres sean ultrarrápidos.

## Eficiencia de Tokens (Caveman Mode)
- Skill configurada en `.agents/skills/caveman`.
- Respuestas directas, concisas y sin ceremonias ("why many token when few do trick").
- Carga técnica y código fuente 100% íntegros y exactos.
- Edición quirúrgica (mostrar solo diffs/bloques relevantes).

## Navegación y Revisión Web (agent-browser)
- Skill configurada en `.agents/skills/agent-browser`.
- Siempre que se pida "revisa la pagina" o auditar una URL: usar `agent-browser` para navegar e interactuar mediante snapshots (`@eN`) y screenshots.
- Si se requieren credenciales para acceder a la web/sección privada: solicitarlas al usuario, introducirlas y acceder.
