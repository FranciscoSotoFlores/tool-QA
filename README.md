# QA Tracker

App web minimalista y responsive para gestionar los **bugs por sprint** entre QA y desarrollo.
Hecha con HTML, CSS y JavaScript (módulos ES), sin frameworks ni proceso de build.
Se publica en **GitHub Pages** y guarda los datos en **Google Sheets** (las imágenes de evidencia van a **Google Drive**).

## Funcionalidades

- **Sprints**: crear, editar y eliminar (nombre + fecha de inicio + fecha de fin). Muestran su estado: *Planificado*, *En curso* o *Finalizado*.
- **Bugs por sprint**: crear, editar, eliminar y listar.
  - Título, **categoría** (Frontend, Backend, Base de datos…), severidad (Baja / Media / Alta / Crítica) y descripción u observaciones en **texto libre o listas** (viñetas `- ` o pasos `1. `; Enter continúa la lista). Los tres son obligatorios.
  - **Asignado a** (opcional): desarrollador responsable, elegido de la lista de usuarios Dev activos. También se puede buscar por su nombre.
  - **Varias imágenes** de evidencia: botón, arrastrar y soltar, o **pegar una captura con Ctrl+V**. Se comprimen en el navegador antes de subirlas.
  - Se guardan quién lo reportó, la fecha de reporte, la de última actualización y la de resolución.
- **Usuarios y roles** con **token personal**: cada persona entra con su propio token, que la identifica y define lo que puede hacer.

  | Rol | Puede |
  |---|---|
  | **QA** (Juan Pablo) | Crear, editar y eliminar sprints y bugs. Asignar. Aprobar, rechazar o reabrir bugs. Comentar. |
  | **Dev** (Victor, Daniel, Henry, Francisco) | Iniciar los bugs que tiene asignados, enviarlos a verificación con una observación y comentar. Un bug sin asignar no se puede iniciar: QA debe asignarlo primero. |

- **Flujo de estados**: `Pendiente → En progreso → Por verificar → Resuelto`.
  - El dev pulsa **Iniciar** y después **Enviar a QA** con una observación opcional (qué corrigió y dónde probarlo).
  - QA **aprueba** el bug (pasa a resuelto) o lo **rechaza** con un motivo obligatorio (vuelve a pendiente). También puede **reabrir** un bug resuelto. Cada rechazo o reapertura suma al contador **Reabierto ×N**.
- **Notificaciones por correo**: cuando QA asigna un bug (al dev), cuando un dev lo envía a verificación (a QA, con la observación) y cuando QA rechaza la corrección (al dev, con el motivo). Traen un botón **Ver bug** que abre la app directamente en ese bug.
- **Historial de actividad** en el detalle de cada bug: quién hizo qué y cuándo, cambios de estado, observaciones y **comentarios**.
- **Mi bandeja**: lo que espera una acción tuya (dev: sus bugs pendientes o en progreso; QA: lo que está por verificar). Tiene un contador en la lista y en cada sprint del menú lateral.
- **Búsqueda** y **filtros** por estado, desarrollador y categoría.
- **Lista o tablero (Kanban)**: en cada sprint se puede ver la lista paginada o un tablero con una columna por estado (Pendiente, En progreso, Por verificar, Resuelto). La elección se recuerda en cada navegador.
- **Pegar capturas**: al reportar o editar un bug, Ctrl+V con una captura en el portapapeles la agrega como evidencia, sin guardarla antes como archivo.
- **Acerca de** (ícono ⓘ arriba a la derecha): explica qué es la app, el flujo de un bug, sus funciones y los atajos.
- **Atajos de teclado**: `N` nuevo bug (QA, dentro de un sprint), `/` buscar, `Esc` cerrar ventanas o limpiar la búsqueda.
- **Actualización automática**: cada minuto la app trae los cambios del resto del equipo, sin recargar. Se pausa con la pestaña oculta o con una ventana abierta.
- **App instalable (PWA)**: en Chrome o Edge (PC y Android) aparece el botón **Instalar app** arriba a la derecha; en iPhone/iPad, desde Safari → Compartir → **Agregar a inicio**. La interfaz se guarda en el dispositivo y abre al instante. Los datos siempre se piden a Google Sheets (sin conexión la app abre, pero avisa que no pudo cargar los datos). Cuando se publica una versión nueva aparece **"Hay una nueva versión · Actualizar"**: ya no hace falta Ctrl+F5.
- **Equipo** (menú lateral), por defecto del sprint activo (o de todos los sprints, o de uno en particular):
  - **QA**: bugs reportados, cuántos esperan su verificación, cuántos siguen sin asignar, cuántos se reabrieron, cuántos verificó y los críticos abiertos. Los bugs creados antes de los usuarios personales (o con el token compartido) se atribuyen al QA cuando hay uno solo.
  - **Desarrolladores**: bugs asignados y cuántos están pendientes, en progreso, por verificar y resueltos.
- **Reporte en PDF** (solo QA, *Exportar reporte* en el menú lateral): elige un período (sprint en curso, últimos 7 o 30 días, este mes, mes anterior, desde el inicio o fechas personalizadas), si cuentan los bugs **reportados** o los **resueltos** en ese período, y opcionalmente sprint, estado y severidad. Muestra cuántos bugs entrarán antes de generarlo. El documento (A4) trae indicadores, gráficos por estado, severidad y categoría y el detalle por sprint (con la descripción si se marca la opción; sin imágenes). Se abre el diálogo de impresión: en *Destino* elige **Guardar como PDF**.
- **Indicadores**: total y tasa de resolución, más pendientes, en progreso, por verificar y resueltos, por sprint y en general.
- **Gráficos SVG** (sin librerías): dona por estado, barras por severidad y barras apiladas por sprint. Tienen tooltip, se pueden usar con teclado y traen una tabla de datos accesible. Los colores de los estados están validados para personas con daltonismo.
- Tema **claro/oscuro** y diseño **responsive** (en móvil la lista de sprints pasa a un menú lateral).
- **Todos los datos viven en Google Sheets/Drive.** En el navegador solo se recuerdan el tema y la conexión (URL + token).

## Estructura

```
tool-QA/
├── index.html               # Página de la app
├── design-system.html       # Página de muestra del sistema de diseño
├── .nojekyll                # Para que GitHub Pages sirva los archivos tal cual
├── assets/favicon.svg
├── css/
│   ├── tokens.css           # Sistema de diseño: color, tipografía, espaciado… (claro/oscuro)
│   ├── base.css             # Reset y utilidades
│   ├── components.css       # Botones, campos, badges, modal, toast…
│   ├── layout.css           # Cabecera, sidebar, vistas y responsive
│   ├── charts.css           # Estilos de los gráficos
│   └── report.css           # Reporte en PDF: diálogo y documento de impresión (A4)
├── js/
│   ├── main.js              # Arranque, enrutado (#sprint/<id>) y acciones de la interfaz
│   ├── config.js            # Configuración global
│   ├── domain/models.js     # Reglas de negocio puras (validación, estadísticas)
│   ├── domain/report.js     # Reporte por fechas: filtros y cálculos
│   ├── core/                # store.js (estado), selectors.js, actions.js (casos de uso)
│   ├── services/            # repository → remoteAdapter (Apps Script), imageService, settings
│   ├── views/               # sidebar, header (+KPIs), statsPanel, bugList, reportPrint (PDF)
│   ├── ui/                  # modal, formularios, toast, lightbox, imagePicker, tema…
│   ├── charts/              # donut, bars, legend, tooltip (SVG)
│   └── utils/               # dom, format, richText, id
└── apps-script/Code.gs      # Backend (Google Apps Script → Sheets + Drive)
```

**Flujo de datos:** las vistas leen el estado (`store`) y llaman a `actions`. Las acciones usan el `repository`, que habla con **Google Sheets** a través de Apps Script. Sin URL y token configurados, la app muestra la pantalla de conexión y no permite crear nada. Las vistas nunca acceden a los datos directamente.

---

## Paso a paso: lo que tienes que hacer tú

### 1. Crear la hoja de cálculo (base de datos)

1. Entra a [Google Sheets](https://sheets.google.com) y crea una hoja en blanco. Ponle un nombre, por ejemplo **"QA Tracker DB"**.
2. No hace falta crear columnas: el script las crea solo.

### 2. Pegar el backend (Apps Script)

1. En esa hoja abre **Extensiones → Apps Script**.
2. Borra el contenido de `Código.gs` y pega **todo** el contenido de [`apps-script/Code.gs`](apps-script/Code.gs).
3. Guarda (💾 o `Ctrl+S`). Si quieres, ponle un nombre al proyecto, por ejemplo "QA Tracker API".

### 3. Ejecutar `setup()` una sola vez

1. En la barra superior del editor, elige la función **`setup`** en el desplegable y pulsa **▶ Ejecutar**.
2. Google te pedirá **permisos** (Sheets y Drive): *Revisar permisos → elige tu cuenta → Permitir*.
   - Si aparece "Google no ha verificado esta app": *Configuración avanzada → Ir a QA Tracker API (no seguro)*. Es normal, porque el script es tuyo.
3. `setup()` crea las hojas **Sprints**, **Bugs**, **Usuarios** e **Historial**, y la carpeta **"QA Tracker - Evidencias"** en tu Drive.

### 3b. Generar el token de cada persona

1. Vuelve a la hoja de cálculo y **recárgala** (F5). Aparece el menú **QA Tracker**.
2. Abre la hoja **Usuarios**. Ya trae a Juan Pablo (QA) y a los cuatro devs.
3. Haz clic en la fila de una persona → **QA Tracker → Generar token para el usuario seleccionado**.
4. Copia el token que aparece y **envíaselo a esa persona por un canal privado**. No se vuelve a mostrar: en la hoja solo queda su hash.
5. Repite el paso para cada persona.

6. Llena la columna **email** de cada persona para que reciba las notificaciones. Si una persona no tiene email, no recibe correos.

Los correos se guardan en la hoja (que es privada) y no en `Code.gs`, porque el código queda público en GitHub. Salen desde la cuenta que implementó el script.

Para sumar a alguien, agrega una fila con su **nombre**, el **rol** (`QA` o `Dev`), **activo** = `SI` y su **email**, y genera su token. Para quitarle el acceso, pon **activo** = `NO` o usa **Revocar token del usuario seleccionado**.

### 4. Implementar como Aplicación web

1. Pulsa **Implementar → Nueva implementación**.
2. En el engranaje ⚙ de "Seleccionar tipo", elige **Aplicación web**.
3. Configura:
   - **Ejecutar como:** *Yo (tu cuenta)*
   - **Quién tiene acceso:** *Cualquier usuario* (*Anyone*)
4. Pulsa **Implementar** y **copia la URL** de la aplicación web (termina en `/exec`).
   - Cuenta personal: `https://script.google.com/macros/s/…/exec`
   - Cuenta de Google Workspace: `https://script.google.com/a/macros/<tu-dominio>/s/…/exec` (también es válida).

> Aunque el acceso diga "Cualquier usuario", sin un **token** válido nadie puede leer ni escribir datos.

### 5. Publicar en GitHub Pages

1. Crea un repositorio en GitHub, por ejemplo `qa-tracker`.
2. Sube los archivos del proyecto a la rama `main`, con `index.html` en la raíz:
   ```bash
   git init
   git add .
   git commit -m "QA Tracker inicial"
   git branch -M main
   git remote add origin https://github.com/<tu-usuario>/qa-tracker.git
   git push -u origin main
   ```
3. En GitHub ve a **Settings → Pages**:
   - **Source:** *Deploy from a branch*
   - **Branch:** `main` / carpeta `/ (root)` → **Save**
4. En 1 o 2 minutos la app estará en `https://<tu-usuario>.github.io/qa-tracker/`.

### 6. Conectar la app con Google Sheets

1. Abre la app publicada y pulsa **⚙ Configuración** (arriba a la derecha).
2. La **URL de conexión** (la URL de la Web App) ya viene precargada desde `js/config.js` (`defaultApiUrl`). Solo pega **tu token personal**. Si cambias de implementación, actualiza esa URL.
3. Pulsa **Probar conexión** (dice "Conectado como …") y luego **Guardar y conectar**. Arriba a la derecha aparece tu nombre y tu rol.

La configuración se guarda **en cada navegador**: cada persona hace este paso una vez con **su** token.
La URL no es secreta, por eso está en `js/config.js`. El token **nunca** va en el código.

### 7. Probar

1. Crea un sprint (por ejemplo "Sprint 5", con sus fechas).
2. Reporta un bug con una captura (`Ctrl+V` dentro del formulario).
3. Revisa que aparezca una fila en la hoja **Bugs** y la imagen en la carpeta de Drive.

---

## Mantenimiento

| Tarea | Cómo hacerlo |
|---|---|
| Cambiar el código del backend | Edita `Code.gs` → **Implementar → Gestionar implementaciones → ✏ Editar → Versión: Nueva versión → Implementar**. Así la URL **no cambia**. |
| Agregar o quitar personas, o cambiar su rol | En la hoja **Usuarios** (ver paso 3b). La lista de desarrolladores de la app son los usuarios **Dev** con activo = `SI`. Los bugs ya asignados conservan su nombre. No hace falta publicar una versión nueva. |
| Dejar de enviar correos a alguien | Borra su **email** en la hoja Usuarios. |
| Agregar o quitar categorías | Edita `CATEGORIES` al inicio de `Code.gs` y publica una **nueva versión**. |
| Agregar un archivo nuevo a la app (JS, CSS, imagen) | Súmalo a la lista `PRECACHE` de `sw.js` para que esté disponible desde la primera carga. Si se olvida, igual funciona: se guarda la primera vez que se usa. No hay que cambiar números de versión: la app detecta sola los archivos cambiados. |
| Token filtrado o perdido | Selecciona a la persona en **Usuarios** → **QA Tracker → Generar token** (el anterior deja de funcionar) y entrégale el nuevo. |
| Token compartido antiguo | Mientras exista, entra como QA ("Token compartido", con aviso en la app). Cuando todos usen su token: **QA Tracker → Desactivar token compartido**. |
| Copia de seguridad | *Archivo → Crear una copia* de la hoja. Las imágenes están en la carpeta de Drive. |
| Probar en tu computadora | Sirve la carpeta con un servidor estático, por ejemplo `npx serve .` o la extensión *Live Server* de VS Code. Abrir `index.html` con doble clic **no funciona**, porque los módulos ES necesitan `http://`. |
| Ver el sistema de diseño | Abre `/design-system.html`. |

## Solución de problemas

- **"No se pudo conectar con Google Apps Script"**: revisa que la URL termine en `/exec` (no en `/dev`) y que el acceso sea *Cualquier usuario*. Si usas una cuenta de **Google Workspace** (empresa), es posible que el administrador solo permita "Cualquier usuario de *tu dominio*". En ese caso la app no podrá llamar a la API desde GitHub Pages. Pide al administrador que habilite el acceso público para Apps Script o despliega el script con una cuenta personal.
- **"Token de acceso inválido o revocado"**: genera un token nuevo para esa persona desde el menú **QA Tracker**.
- **"Tu acceso está desactivado"**: en la hoja **Usuarios**, la columna *activo* de esa persona está en `NO`.
- **"Solo QA puede realizar esta acción"** o **"Este bug está asignado a…"**: el rol o la asignación no permiten esa acción. Los permisos se validan en el servidor.
- **No llegan los correos**: revisa que la persona tenga un **email** válido en Usuarios, que esté activa y que no haya sido ella misma quien hizo la acción (nadie recibe correos de sus propias acciones). Revisa también la carpeta de spam. Los errores de envío quedan en *Apps Script → Ejecuciones*; el bug se guarda igual.
- **No veo el menú QA Tracker**: recarga la hoja después de pegar el nuevo `Code.gs`.
- **Las imágenes no se ven**: algunos dominios de Workspace bloquean compartir "cualquiera con el enlace". Pide permiso al administrador o usa una cuenta personal para el script.
- **Cambié `Code.gs` y no se aplica**: tienes que publicar una **nueva versión** de la implementación (ver Mantenimiento).

## Seguridad

- Todo el texto del usuario se pinta con `textContent` y nodos DOM (nunca con `innerHTML`), así que no hay riesgo de XSS.
- Cada persona tiene su **propio token**. En la hoja solo se guarda su **hash SHA-256**, así que quien vea la hoja no puede usarlo.
- El token viaja en el **cuerpo** de la petición, no en la URL, y solo se guarda en el navegador de su dueño.
- Los **permisos por rol se validan en el backend**. La interfaz además oculta lo que el rol no puede hacer.
- El backend valida todos los datos, usa `LockService` para que dos escrituras a la vez no se pisen y limita el tamaño y la cantidad de imágenes.
