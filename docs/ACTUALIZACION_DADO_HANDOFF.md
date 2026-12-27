# Actualización del dado · Entrega integrada de las fases 1 a 6

Base publicada comprobada en GitHub, c3d829e. Rama local actualizacion-dado/completa. Los apuntes de fase 1 al final son históricos. Las instrucciones vigentes de uso están en README.md.

## Fases 2 a 5

- **2 · bfff445**. src/vinculos.js y src/vinculos-ui.js validan y resuelven de cero a tres claves únicas por habilidad. src/cards.js y src/main.js actualizan la ficha al cambiar el catálogo. Se conservan variantes, niveles y las fórmulas originales. La relación estadisticas se guarda en el compendio y en los formatos de respaldo.
- **3 · 75193c0**. El campo opcional subLoremaster de jugadores permite delegar sin límite adicional. src/state.js, src/rooms.js, src/main.js y firestore.rules separan la titularidad de la administración. Los controles de fichas, inventario, archivos, turnos, mapa, dados y catálogo usan puedeAdministrar. Solo el titular asigna o retira roles. El rol de una cuenta histórica restaurada no otorga acceso a la nueva sala.
- **4 · 87c0d5f**. src/avanzado.js, src/compendio.js, src/datos.js, index.html y css/tema.css incorporan una tabla sobre el catálogo y las fichas reales, con controles de cambios concurrentes. Las variantes se editan en la entrada principal. Las cuatro claves de estadísticas siguen siendo fijas. El editor cambia sus valores finales por personaje.
- **5 · 87c0d5f**. La misma interfaz reutiliza src/upload.js y src/rooms.js. config.fondoGeneral es opcional. El terreno conserva fondoUrl y fondoRect. src/respaldo.js y src/partida-logica.js conservan ambos fondos. No se requiere migración masiva.

## Fase 6 · Verificación y publicación

Las 22 pruebas de Node pasaron, incluidas tests/actualizacion.test.mjs y las pruebas anteriores. En Chromium y el emulador local de Firestore se verificaron dos sesiones, delegación y retirada, denegación de cambios de titular y rol, edición de vínculos, alta y baja de objetos, ambos fondos con imágenes de prueba por URL, creación manual y con ruletas, fichas antiguas, recarga, tope de vida y restauración. Se corrigió el riesgo de sobrescribir una edición ajena al guardar desde el catálogo. No quedaron fallos en los recorridos ejecutados.

Pendientes de producción: autenticación real, comprobación de subida real a Cloudinary, libro XLSX real y despliegue. El editor guarda por fila. Si detecta cambios ajenos, conserva tus apuntes y actualiza la tabla antes de repetir. No se modificaron salas reales.

Para continuar, verifica la rama y el estado, integra el paquete mediante avance rápido y ejecuta node --test "tests/*.test.mjs". Compara y respalda las reglas vigentes. Publica firestore.rules en Firebase y luego sube main a GitHub. Verifica Pages con una sala de prueba y dos identidades. No hay otra fase de desarrollo planificada.

---

# Actualización del dado · Fase 1

**Auditoría y reglas de raza · 27 de diciembre de 2026**

Código completado y verificado localmente en `actualizacion-dado/fase-1`. La base es `ea4749cd133cf29ac5a6407d12d4cc87ae5c472a` de `main` en MeleviYUMExd/vtt. El commit de código es `6757255`. El siguiente commit incluye esta guía. Al preparar la entrega quedaban pendientes el envío a GitHub, el despliegue de las reglas y la verificación en producción.

## Cómo está organizado el proyecto

La aplicación es un sitio estático en español con módulos ES, HTML y CSS. No usa compilador. `src/main.js` abre la sesión anónima de Firebase, conecta los listeners y coordina la sala. `src/state.js` mantiene la sesión en memoria. El propietario de `salas/{codigo}` se identifica con `loremasterId`. La ficha de participante aporta `esLoremaster` a la interfaz. Firestore decide qué escrituras admite.

El catálogo único está en `salas/{codigo}/compendio`. Las categorías son `razas`, `habilidades`, `objetos` y `spawn`. Las subrazas y variantes viven en `subOpciones`. Las evoluciones están en `niveles`. El inventario y las habilidades equipadas viven dentro de cada documento de `personajes`. Las cuatro estadísticas son vida, fuerza, magia y encanto. El mapa usa canvas, los archivos de imagen se suben a Cloudinary y el tablero ya tiene `config.fondoUrl`. No se modificaron los fondos, los turnos, la autenticación ni el sistema de subida.

## Uso y decisiones de la fase 1

1. En **Datos → Habilidades** crea las entradas que necesites. En **Razas** elige la base, el bono entero y la vida máxima positiva. Cada casilla se activa por separado y ambas aparecen marcadas por defecto. Los valores iniciales son bono cero y límite 15.
2. El catálogo original no incluía cuatro habilidades básicas fijas. Al activar la opción se eligen cuatro habilidades distintas de la base. Desactivar la opción conserva la selección. Las habilidades siguen usando las variantes, niveles y el editor existentes. No se pueden borrar del catálogo mientras sean básicas activas.
3. **Nuevo personaje** pide primero raza y subraza, luego habilidades y punto de partida, y por último permite tirar los cuatro dados de 0 a 4. Se puede elegir manualmente o usar las ruletas. Si el catálogo está vacío se puede continuar. Repetir la tirada conserva las elecciones y sustituye los dados.
4. El bono se aplica a un único atributo al resolver la tirada. Los valores se acotan al rango del juego. El límite de vida racial sustituye el 15 y puede ser mayor o menor. La tarjeta permite ajustar la vida hasta ese límite. Se corrigió la pérdida del punto de partida al guardar y respaldar.
5. Las básicas se almacenan dentro de `habilidades` con la marca `basicaRacial`. No usan las 1–3 ranuras generales ni las 0–2 extra. Al cambiar de raza se retiran las habilidades otorgadas por la raza anterior que ya no correspondan. Una habilidad ya adquirida se conserva una sola vez y mantiene su nivel y variante.
6. Cada ficha conserva las reglas que se aplicaron al crearla. Editar el catálogo no recalcula fichas antiguas automáticamente. Para adoptar los cambios, usa **Editar personaje → Raza → Aplicar raza**. Al cambiar el bono, la transacción retira el incremento efectivo anterior y calcula el nuevo. Volver a aplicar la misma configuración conserva los ajustes de la partida.
7. El jugador mantiene lectura y ruletas. La edición del catálogo queda restringida al Loremaster en la interfaz y en Firestore. El rol Sub-Loremaster corresponde a la fase 3.

## Datos y compatibilidad

No se necesitan colecciones nuevas ni migraciones masivas. La propiedad opcional `reglas` en una raza guarda la siguiente estructura. Los identificadores de básicas se toman de las habilidades de la sala.

```json
{
  "estadistica": "fuerza",
  "bono": 0,
  "aplicarBono": true,
  "vidaMax": 15,
  "aplicarVida": true,
  "basicasActivas": false,
  "basicas": []
}
```

En la ficha, `raza.reglas` conserva la configuración y `raza.bonoAplicado` el incremento efectivo después de los topes. `stats` contiene los resultados finales. `vidaActual` y `magiaActual` siguen siendo recursos separados. Al cargar o guardar una ficha se leen los valores finales directamente. Las fichas sin reglas mantienen sus valores y el límite de 15.

Se conserva el formato de respaldo v1. `reglas` es una columna JSON opcional al importar CSV o XLSX y al exportar CSV. Una plantilla antigua sin dicha columna conserva la configuración de una raza existente. Para trasladar todas las referencias, exporta el compendio completo. Si importas solo las razas, las habilidades referidas también deben estar en la sala con sus mismos identificadores.

## Archivos

| Área | Archivos |
| --- | --- |
| Lógica y controles nuevos | `src/razas.js`, `src/razas-ui.js` |
| Catálogo | `src/compendio-logica.js`, `src/datos.js` |
| Creación y dados | `src/pj-form.js`, `src/sorteo.js`, `src/sorteo-logica.js`, `index.html`, `css/tema.css` |
| Personajes | `src/characters.js`, `src/ficha-logica.js`, `src/editor-ficha.js`, `src/cards.js` |
| Datos y autorización | `src/formatos.js`, `src/partida-logica.js`, `src/respaldo.js`, `firestore.rules` |
| Pruebas y guía | `tests/razas.test.mjs`, `README.md`, `docs/ACTUALIZACION_DADO_HANDOFF.md` |

## Verificación y despliegue

- Node.js 24.24.0. Las 14 pruebas originales y las 6 nuevas pasaron con `node --test "tests/*.test.mjs"`. Las comprobaciones de sintaxis y `git diff --check` también pasaron.
- Chromium de escritorio y ventana móvil de 390 × 844. Con dos sesiones locales, Firebase JS 13.3.0 y el emulador Firestore 1.19.8 se verificaron la admisión, edición y lectura del catálogo, ambos modos de creación, las variantes, la persistencia al recargar y el respaldo restaurado en otra sala. Se usaron identidades simuladas del emulador.
- El emulador rechazó la creación, modificación y eliminación de entradas por un jugador admitido. Rechazó también una estadística inexistente, vida máxima cero, básicas duplicadas y una escritura de 24 puntos de vida sobre un límite de 23. Se comprobó la aplicación de reglas a una ficha sin configuración anterior.
- La prueba de navegador fue local. No se usaron cuentas ni datos de producción. Falta verificar el inicio anónimo real, una importación desde un libro XLSX real y el sitio tras publicar. No hay fallos conocidos en los recorridos probados.

Antes de publicar, conserva una copia de las reglas vigentes de Firebase y compáralas con `firestore.rules`. Si hay cambios ajenos, intégralos antes de reemplazar nada. Publica las reglas de la sala en **Firestore Database → Reglas**. Después envía la revisión de código a GitHub y verifica el despliegue de Pages. Son dos despliegues separados. Con las reglas antiguas, Firestore puede rechazar los nuevos campos y permitir edición del catálogo a los jugadores.

Comprueba en una sala de prueba que una raza con Fuerza +3 convierte una tirada de 2 en 5, que un límite de 23 aparece como 23, que la recarga mantiene la fuerza en 5 y que el jugador ve la ficha sin controles administrativos. Exporta la sala antes de tocar una campaña en uso.

## Miniactualización de portada y música

Base de35618. index.html, css/tema.css, src/main.js, src/playlist.js y src/youtube.js incorporan historia, sugerencias de nombre, fondo local y reproductor IFrame de YouTube. Publicar firestore.rules para habilitar musica/estado. No requiere migración. Las 23 pruebas Node pasaron. Se comprobaron importación, reproducción compartida, pausa y silencio individual con dos sesiones en emulador y un doble local del reproductor. Falta comprobar audio real, restricciones de inserción y latencia en Pages.
