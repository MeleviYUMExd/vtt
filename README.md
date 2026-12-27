# Mesa de rol

Mesa virtual para el Loremaster y sus jugadores. Frontend estático con ES Modules, Firebase Auth anónimo, Firestore y Cloudinary.

## Abrir y probar

1. Abre en VS Code la carpeta que contiene este archivo e `index.html`. Inicia Live Server.
2. Abre la dirección local en una ventana normal. Escribe un nombre y un código de cuatro caracteres y crea la sala. Esta ventana será la del Loremaster.
3. Copia el enlace de invitación y ábrelo en incógnito usando el mismo origen. Entra con otro nombre. Desde la primera ventana, admite al jugador.
4. La app carga el SDK y las imágenes por Internet. La importación de Excel carga SheetJS únicamente al abrir un XLSX. Conserva la configuración del ZIP original.
5. Para usar los nuevos permisos publica el contenido completo de `firestore.rules` desde Firebase Console → Firestore Database → Reglas. Guarda una copia de tus reglas publicadas antes del cambio. Publicar el frontend en GitHub Pages y publicar las reglas son dos operaciones independientes.

![Paisaje del tablero y un token de ejemplo](assets/tablero-dia.png)

## Preparar un personaje

1. El Loremaster abre **☰ Datos → Habilidades**. Si quiere dar cuatro habilidades básicas a una raza, primero crea cuatro entradas distintas.
2. En **Razas → Añadir** o **Editar**, selecciona la estadística, escribe el bono y define la vida máxima. Cada casilla funciona por separado. El límite habitual es 15. Al activar las cuatro básicas, elige las habilidades del catálogo.
3. Pulsa **Nuevo personaje**, escribe su nombre y elige o sortea la raza. Selecciona la subraza cuando corresponda. Después, elige o sortea las habilidades. Las básicas raciales dejan libres las ranuras habituales.
4. Revisa el resumen y pulsa **Tirar estadísticas**. Cada casilla muestra el resultado final y el dado original de 0 a 4. Al repetir se usan dados nuevos y se mantiene la selección previa. Pulsa **Guardar**.
5. Para actualizar una ficha existente con los cambios del catálogo, usa **Editar personaje → Raza → Aplicar raza**. Las fichas conservan sus valores hasta que el Loremaster aplique el cambio.

Los jugadores pueden consultar el catálogo y girar ruletas. El Loremaster y los Sub-Loremasters pueden editarlo. Publica las reglas de Firestore antes de usar la actualización con una sala real. Consulta [la guía de continuidad](docs/ACTUALIZACION_DADO_HANDOFF.md).

## Administración compartida

- En **En la mesa**, el titular puede usar **Hacer Sub-Loremaster** y **Retirar rol** con cada participante admitido. Antes de expulsar o reasignar a un colaborador, retira su rol.
- En **Datos → Habilidades**, usa **+ Agregar estadística** hasta tres veces. Las fichas muestran los valores actuales. La columna opcional `estadisticas` guarda las claves en una lista JSON.
- En **Editor avanzado**, filtra la categoría, busca por nombre y pulsa una cabecera para ordenar. Guarda cada fila modificada. En Subrazas y Subhabilidades, añade o quita una línea del registro principal. En Estadísticas se editan las cuatro estadísticas de cada personaje y sus recursos actuales. Usa **Actualizar** para ver ediciones ajenas.
- En **Cambiar fondo**, elige una imagen local o una URL HTTPS para la interfaz o el tablero. Cada uno tiene su propio botón **Restablecer**. Las imágenes subidas usan Cloudinary.

## Durante la partida

- **Fichas.** Pulsa **Editar personaje**. Puedes dar una ranura extra, crear una habilidad en la base, volver a la ficha, elegir la ranura libre y equipar la habilidad. El selector se actualiza con el compendio. Las variantes se eligen por separado del nivel. Se mantienen 1–3 casillas base y hasta 2 extra.
- **Inventario.** Elige un objeto de la base y una cantidad. Desde la fila de la ficha puedes consumir una unidad, fijar la cantidad, cambiar el objeto o quitarlo. Diez tipos distintos ocupan las diez casillas. Las unidades de un tipo se apilan.
- **Razas.** En ☰ Datos → Razas, escribe una subraza por línea. Si sale una raza con opciones se gira la misma ruleta adicional que ya usan las habilidades. El resultado se guarda en la ficha. También puedes escoger raza y subraza manualmente.
- **Tokens.** El jugador mueve, escala y borra los suyos. El Loremaster elige **Dueño del token** antes de añadirlo o usa **Asignar token seleccionado** para entregar una pieza existente. Selecciona la pieza y pulsa Supr o **Borrar token**. Para borrar el personaje, enfoca su tarjeta y pulsa Supr o su botón **Borrar**. Ambas acciones solicitan confirmación.
- **Sesión perdida.** Admite la cuenta nueva, selecciónala en **Dueño del token** y pulsa **Reasignar cuenta** junto al nombre anterior. Comprueba los nombres en la confirmación. Se trasladan fichas y piezas y se retira el registro anterior de esa sala. Si se corta la conexión, repite la operación con el mismo destino.
- **Móvil.** Alterna mapa y fichas con el botón de la cabecera. Dos dedos controlan el zoom sin guardar un movimiento de token.
- **Cupo.** El Loremaster ajusta las plazas desde **Cupo**. En salas nuevas el valor inicial es ocho, incluyendo al Loremaster. Las personas en pausa conservan su plaza.

## Bases de datos y campañas

**Archivos de la mesa** permite elegir una sola base o todo el compendio. El JSON conserva la estructura completa. El CSV y la primera hoja de XLSX aceptan las columnas `id,categoria,nombre,descripcion,subOpciones,niveles,reglas,estadisticas`. Las plantillas anteriores siguen funcionando. La columna opcional `reglas` guarda un objeto JSON para las razas. `subOpciones` y `niveles` contienen listas JSON de texto, por ejemplo `["Lunar","Del bosque"]`. Las categorías son `razas`, `objetos`, `habilidades` y `spawn`. Usa el botón **Plantilla CSV** para empezar. El ID de la fila se mantiene estable entre exportaciones. La vista previa indica qué filas se crearán, actualizarán o quedarán iguales.

**Exportar partida** incluye participantes históricos, fichas, objetos, niveles, configuración, tokens, compendio, turnos y el historial completo. Hazlo durante una pausa, pues las colecciones se leen por páginas. Las imágenes siguen siendo enlaces externos. Un ZIP del proyecto respalda el código; el JSON respalda los datos de una sala.

**Restaurar partida** está disponible en la portada y en **Archivos de la mesa**. Indica un nombre, elige el JSON y un código nuevo, revisa la vista previa y confirma. Si se interrumpe la carga, repite con el mismo archivo, código, origen y sesión del Loremaster. La sala se abre al terminar. Admite a los jugadores y reasigna los personajes y tokens. Pulsa **Reanudar partida restaurada** al asignar los personajes de la cola. Los participantes históricos quedan en el archivo de la sala y no reciben acceso.

## Verificación

Con Node.js 24 desde la raíz:

```sh
node --test "tests/*.test.mjs"
```

En PowerShell también puedes ejecutar los archivos individualmente:

```powershell
Get-ChildItem tests -Filter *.test.mjs | ForEach-Object {
    node $_.FullName
    if ($LASTEXITCODE -ne 0) { throw "Falló $($_.Name)" }
}
```

Las pruebas locales cubren lógica de juego, eventos de selección y permisos de la interfaz, CSV y el recorrido de exportación y restauración con un adaptador en memoria. Para validar la instalación de Firebase abre dos sesiones y comprueba que el jugador mueve y borra su token, que la pieza ajena sigue en el mapa, que una habilidad y una cantidad se actualizan en ambas pantallas y que las reglas publicadas corresponden a esta versión.

## Portada y Playlist

La portada propone uno de cuatro nombres editables. El código y las invitaciones se mantienen. El fondo de portada y la cola personal se guardan en el navegador. En los enlaces con vídeo y lista puedes elegir solo la canción.

En la barra superior, abre Playlist. El Loremaster y sus colaboradores pueden añadir las listas de portada, pegar enlaces o elegir una pista para la sala. La cola y las órdenes se guardan en salas/{codigo}/musica/estado. Usa los botones de Playlist para los cambios compartidos. El volumen y el silencio son locales. Cerrar la cola deja visible el reproductor compacto. Si el navegador bloquea el audio, pulsa Escuchar. YouTube puede limitar vídeos, listas privadas o reproducción insertada. La sincronización es aproximada y puede variar por anuncios y conexión. La música no se incluye en el respaldo de campaña.
