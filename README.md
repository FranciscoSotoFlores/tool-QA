# QA Tracker

App web minimalista y responsive para que QA gestione los **bugs por sprint**.
Hecha con HTML, CSS y JavaScript (módulos ES), sin frameworks ni proceso de build.
Se publica en **GitHub Pages** y guarda los datos en **Google Sheets** (las imágenes de evidencia van a **Google Drive**).

## Funcionalidades

- **Sprints**: crear, editar y eliminar (nombre + fecha de inicio + fecha de fin). Muestran su estado: *Planificado*, *En curso* o *Finalizado*.
- **Bugs por sprint**: crear, editar, eliminar y listar.
  - Título, **categoría** (Frontend, Backend, Base de datos…), severidad (Baja / Media / Alta / Crítica) y descripción u observaciones en **texto libre o listas** (viñetas `- ` o pasos `1. `; Enter continúa la lista). Los tres son obligatorios.
  - **Asignado a** (opcional): desarrollador responsable, elegido de una lista. También se puede buscar por su nombre.
  - **Varias imágenes** de evidencia: botón, arrastrar y soltar, o **pegar una captura con Ctrl+V**. Se comprimen en el navegador antes de subirlas.
  - Todo bug nace **pendiente**. QA lo marca como **resuelto** con un clic. Se guardan la fecha de reporte, la de última actualización y la de resolución.
- **Búsqueda** y **filtro** (Todos / Pendientes / Resueltos).
- **Indicadores**: total, pendientes, resueltos y tasa de resolución, por sprint y en general.
- **Gráficos SVG** (sin librerías): dona de resueltos frente a pendientes, barras por severidad y barras apiladas por sprint. Tienen tooltip, se pueden usar con teclado y traen una tabla de datos accesible.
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
│   └── charts.css           # Estilos de los gráficos
├── js/
│   ├── main.js              # Arranque, enrutado (#sprint/<id>) y acciones de la interfaz
│   ├── config.js            # Configuración global
│   ├── domain/models.js     # Reglas de negocio puras (validación, estadísticas)
│   ├── core/                # store.js (estado), selectors.js, actions.js (casos de uso)
│   ├── services/            # repository → remoteAdapter (Apps Script), imageService, settings
│   ├── views/               # sidebar, header (+KPIs), statsPanel, bugList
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
3. Abre **Registro de ejecución**. Verás algo así:
   ```
   ✅ Configuración completada.
   📁 Carpeta de evidencias: https://drive.google.com/…
   🔑 API_TOKEN (pégalo en ⚙ Configuración de la app): 3f9a…
   ```
4. **Copia el `API_TOKEN`** y guárdalo en un lugar seguro.

`setup()` crea las hojas **Sprints** y **Bugs** con sus encabezados, la carpeta **"QA Tracker - Evidencias"** en tu Drive y el token de acceso.

### 4. Implementar como Aplicación web

1. Pulsa **Implementar → Nueva implementación**.
2. En el engranaje ⚙ de "Seleccionar tipo", elige **Aplicación web**.
3. Configura:
   - **Ejecutar como:** *Yo (tu cuenta)*
   - **Quién tiene acceso:** *Cualquier usuario* (*Anyone*)
4. Pulsa **Implementar** y **copia la URL** de la aplicación web (termina en `/exec`).
   - Cuenta personal: `https://script.google.com/macros/s/…/exec`
   - Cuenta de Google Workspace: `https://script.google.com/a/macros/<tu-dominio>/s/…/exec` (también es válida).

> Aunque el acceso diga "Cualquier usuario", sin el **token** nadie puede leer ni escribir datos.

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
2. La **URL de la Web App** ya viene precargada desde `js/config.js` (`defaultApiUrl`). Solo pega el **API_TOKEN**. Si cambias de implementación, actualiza esa URL.
3. Pulsa **Probar conexión** y luego **Guardar y conectar**. Arriba debería aparecer la etiqueta **"Google Sheets"**.

La configuración se guarda **en cada navegador**: cada miembro del equipo QA debe hacer este paso una vez.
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
| Agregar o quitar desarrolladores o categorías | Edita `CATALOG` al inicio de `Code.gs` y publica una **nueva versión** de la implementación. La app los toma sola al recargar, sin tocar GitHub. Los bugs ya asignados conservan su nombre aunque saques a esa persona de la lista. |
| Revocar el acceso (token filtrado) | Ejecuta `rotateToken()` en Apps Script y reparte el nuevo token. |
| Copia de seguridad | *Archivo → Crear una copia* de la hoja. Las imágenes están en la carpeta de Drive. |
| Probar en tu computadora | Sirve la carpeta con un servidor estático, por ejemplo `npx serve .` o la extensión *Live Server* de VS Code. Abrir `index.html` con doble clic **no funciona**, porque los módulos ES necesitan `http://`. |
| Ver el sistema de diseño | Abre `/design-system.html`. |

## Solución de problemas

- **"No se pudo conectar con Google Apps Script"**: revisa que la URL termine en `/exec` (no en `/dev`) y que el acceso sea *Cualquier usuario*. Si usas una cuenta de **Google Workspace** (empresa), es posible que el administrador solo permita "Cualquier usuario de *tu dominio*". En ese caso la app no podrá llamar a la API desde GitHub Pages. Pide al administrador que habilite el acceso público para Apps Script o despliega el script con una cuenta personal.
- **"Token de acceso inválido"**: copia el token de nuevo desde el registro de `setup()`, o ejecuta `rotateToken()`.
- **Las imágenes no se ven**: algunos dominios de Workspace bloquean compartir "cualquiera con el enlace". Pide permiso al administrador o usa una cuenta personal para el script.
- **Cambié `Code.gs` y no se aplica**: tienes que publicar una **nueva versión** de la implementación (ver Mantenimiento).

## Seguridad

- Todo el texto del usuario se pinta con `textContent` y nodos DOM (nunca con `innerHTML`), así que no hay riesgo de XSS.
- El token viaja en el **cuerpo** de la petición, no en la URL, y solo se guarda en el navegador de cada usuario.
- El backend valida todos los datos, usa `LockService` para que dos escrituras a la vez no se pisen y limita el tamaño y la cantidad de imágenes.
