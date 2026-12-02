/**
 * QA Tracker — Backend en Google Apps Script
 * ------------------------------------------------------------
 * Base de datos: la hoja de cálculo a la que está vinculado este script.
 *   - Hoja "Sprints": id | name | startDate | endDate | createdAt | updatedAt
 *   - Hoja "Bugs":    id | sprintId | title | description | severity | resolved | images | createdAt | updatedAt | resolvedAt | category | assignee
 *     (las columnas nuevas se agregan siempre al FINAL para no mover datos existentes;
 *      si faltan en la hoja, se crean solas en la primera llamada)
 * Imágenes: carpeta de Google Drive "QA Tracker - Evidencias".
 *
 * API (POST, cuerpo JSON en texto plano):
 *   { "action": "bugs.create", "token": "…", "payload": { … } }
 * Respuesta:
 *   { "ok": true, "data": … }  |  { "ok": false, "error": { "code": "…", "message": "…" } }
 *
 * Pasos: ejecuta setup() una vez → copia el token del registro → implementa como Aplicación web.
 */

const APP = Object.freeze({
  SHEETS: {
    sprints: { name: 'Sprints', headers: ['id', 'name', 'startDate', 'endDate', 'createdAt', 'updatedAt'] },
    bugs: { name: 'Bugs', headers: ['id', 'sprintId', 'title', 'description', 'severity', 'resolved', 'images', 'createdAt', 'updatedAt', 'resolvedAt', 'category', 'assignee'] },
  },
  PROPS: { token: 'API_TOKEN', folderId: 'IMAGES_FOLDER_ID' },
  FOLDER_NAME: 'QA Tracker - Evidencias',
  SEVERITIES: ['low', 'medium', 'high', 'critical'],
  DATE_FIELDS: ['startDate', 'endDate'],
  LIMITS: { sprintName: 80, bugTitle: 200, bugDescription: 20000, imagesPerBug: 10, imageBytes: 8 * 1024 * 1024 },
  LOCK_TIMEOUT_MS: 20000,
});

/**
 * Catálogos que usa la app (se envían en bootstrap). Edita aquí para agregar o
 * quitar desarrolladores o categorías y publica una nueva versión: la app se
 * actualiza sola, sin tocar GitHub.
 * Ojo: si renombras a un dev, los bugs ya asignados conservan el nombre anterior.
 */
const CATALOG = Object.freeze({
  developers: [
    'Victor Manuel Toro',
    'Daniel Fernando Gómez Ortiz',
    'Henry Mogollon',
    'Juan Pablo Jimenez Osorio',
    'Francisco Soto',
  ],
  categories: [
    { value: 'frontend', label: 'Frontend' },
    { value: 'backend', label: 'Backend' },
    { value: 'database', label: 'Base de datos' },
    { value: 'api', label: 'API / Integraciones' },
    { value: 'ui', label: 'UI / UX' },
    { value: 'infra', label: 'Infraestructura / DevOps' },
    { value: 'other', label: 'Otro' },
  ],
});

/* =========================================================================
 * Configuración inicial (ejecutar manualmente desde el editor)
 * ========================================================================= */

function setup() {
  const ss = getSpreadsheet_();
  Object.keys(APP.SHEETS).forEach(function (key) { ensureSheet_(ss, APP.SHEETS[key]); });

  const defaultSheet = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(defaultSheet);

  const props = PropertiesService.getScriptProperties();
  if (!props.getProperty(APP.PROPS.token)) props.setProperty(APP.PROPS.token, generateToken_());
  const folder = getImagesFolder_();

  Logger.log('✅ Configuración completada.');
  Logger.log('📁 Carpeta de evidencias: ' + folder.getUrl());
  Logger.log('🔑 API_TOKEN (pégalo en ⚙ Configuración de la app): ' + props.getProperty(APP.PROPS.token));
}

/** Genera un token nuevo (invalida el anterior). */
function rotateToken() {
  const token = generateToken_();
  PropertiesService.getScriptProperties().setProperty(APP.PROPS.token, token);
  Logger.log('🔑 Nuevo API_TOKEN: ' + token);
}

/* =========================================================================
 * Entrada HTTP
 * ========================================================================= */

function doGet() {
  return json_({ ok: true, data: { service: 'qa-tracker', status: 'ok' } });
}

function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) throw new AppError_('BAD_REQUEST', 'Solicitud vacía.');
    let request;
    try {
      request = JSON.parse(e.postData.contents);
    } catch (err) {
      throw new AppError_('BAD_REQUEST', 'JSON inválido.');
    }
    authorize_(request.token);

    const handler = ROUTES[request.action];
    if (!handler) throw new AppError_('NOT_FOUND', 'Acción no soportada: ' + request.action);
    return json_({ ok: true, data: handler(request.payload || {}) });
  } catch (err) {
    const known = err instanceof AppError_;
    if (!known) console.error(err);
    return json_({ ok: false, error: { code: known ? err.code : 'INTERNAL', message: known ? err.message : 'Error interno: ' + err.message } });
  }
}

/* =========================================================================
 * Rutas (casos de uso)
 * ========================================================================= */

const ROUTES = {
  ping: function () {
    return { status: 'ok', time: new Date().toISOString() };
  },

  bootstrap: function () {
    return { sprints: table_('sprints').all(), bugs: table_('bugs').all(), catalog: CATALOG };
  },

  'sprints.create': function (p) {
    return withLock_(function () {
      const now = nowIso_();
      const sprint = Object.assign({ id: Utilities.getUuid() }, validateSprint_(p), { createdAt: now, updatedAt: now });
      table_('sprints').insert(sprint);
      return sprint;
    });
  },

  'sprints.update': function (p) {
    return withLock_(function () {
      const sprints = table_('sprints');
      const current = sprints.get(requireId_(p.id));
      if (!current) throw new AppError_('NOT_FOUND', 'Sprint no encontrado.');
      const sprint = Object.assign({}, current, validateSprint_(p), { updatedAt: nowIso_() });
      sprints.update(sprint);
      return sprint;
    });
  },

  'sprints.delete': function (p) {
    const id = requireId_(p.id);
    return withLock_(function () {
      const removed = table_('bugs').removeWhere(function (bug) { return bug.sprintId === id; });
      removed.forEach(function (bug) { trashImages_(bug.images); });
      table_('sprints').remove(id);
      return { id: id };
    });
  },

  'bugs.create': function (p) {
    const data = validateBug_(p);
    const sprintId = requireId_(p.sprintId);
    const uploads = p.newImages || [];
    if (uploads.length > APP.LIMITS.imagesPerBug) throw new AppError_('VALIDATION', 'Máximo ' + APP.LIMITS.imagesPerBug + ' imágenes por bug.');

    return withLock_(function () {
      if (!table_('sprints').get(sprintId)) throw new AppError_('NOT_FOUND', 'Sprint no encontrado.');
      const id = Utilities.getUuid();
      const now = nowIso_();
      const bug = Object.assign({ id: id, sprintId: sprintId }, data, {
        resolved: false, // todo bug nace pendiente
        images: saveImages_(uploads, id),
        createdAt: now,
        updatedAt: now,
        resolvedAt: '',
      });
      table_('bugs').insert(bug);
      return bug;
    });
  },

  'bugs.update': function (p) {
    return withLock_(function () {
      const bugs = table_('bugs');
      const current = bugs.get(requireId_(p.id));
      if (!current) throw new AppError_('NOT_FOUND', 'Bug no encontrado.');

      // Solo se validan los campos si se están editando (marcar resuelto no exige
      // completar categoría/descripción en bugs antiguos que no las tenían).
      const merged = Object.assign({}, current);
      const editing = BUG_EDITABLE.filter(function (k) { return k in p; });
      editing.forEach(function (k) { merged[k] = p[k]; });
      if (editing.length) Object.assign(merged, validateBug_(merged, current.assignee));

      if ('resolved' in p) merged.resolved = p.resolved === true;
      if (merged.resolved !== current.resolved) merged.resolvedAt = merged.resolved ? nowIso_() : '';

      if (Array.isArray(p.keepImageIds) || (p.newImages && p.newImages.length)) {
        const keepIds = Array.isArray(p.keepImageIds) ? p.keepImageIds : current.images.map(function (i) { return i.id; });
        const kept = current.images.filter(function (img) { return keepIds.indexOf(img.id) !== -1; });
        const removed = current.images.filter(function (img) { return keepIds.indexOf(img.id) === -1; });
        const uploads = p.newImages || [];
        if (kept.length + uploads.length > APP.LIMITS.imagesPerBug) {
          throw new AppError_('VALIDATION', 'Máximo ' + APP.LIMITS.imagesPerBug + ' imágenes por bug.');
        }
        trashImages_(removed);
        merged.images = kept.concat(saveImages_(uploads, current.id));
      }

      merged.updatedAt = nowIso_();
      bugs.update(merged);
      return merged;
    });
  },

  'bugs.delete': function (p) {
    const id = requireId_(p.id);
    return withLock_(function () {
      const bugs = table_('bugs');
      const bug = bugs.get(id);
      if (bug) {
        trashImages_(bug.images);
        bugs.remove(id);
      }
      return { id: id };
    });
  },
};

/* =========================================================================
 * Validación
 * ========================================================================= */

function validateSprint_(p) {
  const name = String(p.name || '').trim();
  if (!name) throw new AppError_('VALIDATION', 'El nombre del sprint es obligatorio.');
  if (name.length > APP.LIMITS.sprintName) throw new AppError_('VALIDATION', 'Nombre demasiado largo.');
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  if (!iso.test(p.startDate) || !iso.test(p.endDate)) throw new AppError_('VALIDATION', 'Fechas inválidas (formato AAAA-MM-DD).');
  if (p.endDate < p.startDate) throw new AppError_('VALIDATION', 'La fecha de fin debe ser igual o posterior a la de inicio.');
  return { name: name, startDate: p.startDate, endDate: p.endDate };
}

const BUG_EDITABLE = ['title', 'description', 'severity', 'category', 'assignee'];

/** `keepAssignee`: dev ya asignado que se acepta aunque haya salido de la lista. */
function validateBug_(p, keepAssignee) {
  const title = String(p.title || '').trim();
  const description = String(p.description || '').replace(/\s+$/, '');
  const severity = p.severity || 'medium';
  const category = String(p.category || '');
  const assignee = String(p.assignee || '').trim();

  if (!title) throw new AppError_('VALIDATION', 'El título es obligatorio.');
  if (title.length > APP.LIMITS.bugTitle) throw new AppError_('VALIDATION', 'Título demasiado largo.');
  if (!description.trim()) throw new AppError_('VALIDATION', 'La descripción es obligatoria.');
  if (description.length > APP.LIMITS.bugDescription) throw new AppError_('VALIDATION', 'Descripción demasiado larga.');
  if (APP.SEVERITIES.indexOf(severity) === -1) throw new AppError_('VALIDATION', 'Severidad inválida.');
  if (!CATALOG.categories.some(function (c) { return c.value === category; })) {
    throw new AppError_('VALIDATION', 'Selecciona una categoría válida.');
  }
  if (assignee && assignee !== keepAssignee && CATALOG.developers.indexOf(assignee) === -1) {
    throw new AppError_('VALIDATION', 'El desarrollador asignado no existe en la lista.');
  }
  return { title: title, description: description, severity: severity, category: category, assignee: assignee };
}

function requireId_(id) {
  if (!id || typeof id !== 'string') throw new AppError_('VALIDATION', 'Identificador requerido.');
  return id;
}

/* =========================================================================
 * Acceso a hojas (repositorio genérico)
 * ========================================================================= */

function table_(key) {
  const def = APP.SHEETS[key];
  const sheet = getSpreadsheet_().getSheetByName(def.name);
  if (!sheet) throw new AppError_('SETUP', 'No existe la hoja "' + def.name + '". Ejecuta setup() en Apps Script.');
  const width = def.headers.length;

  // Migración automática: si la hoja tiene menos columnas que el esquema
  // (p. ej. se agregaron campos nuevos), se completan los encabezados.
  if (sheet.getLastColumn() < width) {
    sheet.getRange(1, 1, 1, width).setNumberFormat('@').setValues([def.headers]).setFontWeight('bold');
  }

  function rows() {
    const last = sheet.getLastRow();
    if (last < 2) return [];
    return sheet.getRange(2, 1, last - 1, width).getValues();
  }

  function findRow(id) {
    const last = sheet.getLastRow();
    if (last < 2) return -1;
    const ids = sheet.getRange(2, 1, last - 1, 1).getValues();
    for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === id) return i + 2;
    return -1;
  }

  function write(rowIndex, obj) {
    const values = def.headers.map(function (h) { return serialize_(obj[h]); });
    sheet.getRange(rowIndex, 1, 1, width).setNumberFormat('@').setValues([values]);
  }

  return {
    all: function () {
      return rows().filter(function (r) { return r[0]; }).map(function (r) { return toObject_(def.headers, r); });
    },
    get: function (id) {
      const row = findRow(id);
      return row < 0 ? null : toObject_(def.headers, sheet.getRange(row, 1, 1, width).getValues()[0]);
    },
    insert: function (obj) {
      write(sheet.getLastRow() + 1, obj);
    },
    update: function (obj) {
      const row = findRow(obj.id);
      if (row < 0) throw new AppError_('NOT_FOUND', 'Registro no encontrado.');
      write(row, obj);
    },
    remove: function (id) {
      const row = findRow(id);
      if (row > 0) sheet.deleteRow(row);
    },
    /**
     * Elimina las filas que cumplan el predicado en operaciones masivas:
     * lee toda la hoja, conserva las demás filas (en su orden), las escribe
     * de vuelta en UNA sola escritura y limpia las filas sobrantes del final.
     * Mucho más rápido que borrar fila por fila. Seguro frente a escrituras
     * concurrentes de la app porque se ejecuta dentro de withLock_().
     * Devuelve los objetos eliminados.
     */
    removeWhere: function (predicate) {
      const data = rows();
      const kept = [];
      const removed = [];
      data.forEach(function (row) {
        if (!row[0]) return; // descarta filas vacías intermedias
        const obj = toObject_(def.headers, row);
        if (predicate(obj)) removed.push(obj);
        else kept.push(def.headers.map(function (h) { return serialize_(obj[h]); }));
      });
      if (!removed.length) return removed;

      if (kept.length) sheet.getRange(2, 1, kept.length, width).setNumberFormat('@').setValues(kept);
      const leftover = data.length - kept.length;
      if (leftover > 0) sheet.getRange(2 + kept.length, 1, leftover, width).clearContent();
      return removed;
    },
  };
}

function serialize_(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function toObject_(headers, row) {
  const obj = {};
  headers.forEach(function (h, i) {
    let v = row[i];
    if (v instanceof Date) {
      v = APP.DATE_FIELDS.indexOf(h) !== -1
        ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd')
        : v.toISOString();
    }
    if (h === 'resolved') v = v === true || String(v).toLowerCase() === 'true';
    else if (h === 'images') v = parseJson_(v, []);
    else v = v === null || v === undefined ? '' : String(v);
    obj[h] = v;
  });
  return obj;
}

function parseJson_(value, fallback) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch (e) { return fallback; }
}

function ensureSheet_(ss, def) {
  const sheet = ss.getSheetByName(def.name) || ss.insertSheet(def.name);
  sheet.getRange(1, 1, sheet.getMaxRows(), def.headers.length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  return sheet;
}

function getSpreadsheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new AppError_('SETUP', 'El script debe crearse desde la hoja: Extensiones → Apps Script.');
  return ss;
}

/* =========================================================================
 * Imágenes en Google Drive
 * ========================================================================= */

function getImagesFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(APP.PROPS.folderId);
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* se recrea */ }
  }
  const folder = DriveApp.createFolder(APP.FOLDER_NAME);
  props.setProperty(APP.PROPS.folderId, folder.getId());
  return folder;
}

function saveImages_(uploads, bugId) {
  if (!uploads || !uploads.length) return [];
  const folder = getImagesFolder_();
  return uploads.map(function (img, i) {
    if (!img || !img.data || !/^image\//.test(img.mimeType || '')) throw new AppError_('VALIDATION', 'Archivo de imagen inválido.');
    const bytes = Utilities.base64Decode(img.data);
    if (bytes.length > APP.LIMITS.imageBytes) throw new AppError_('VALIDATION', 'Imagen demasiado grande.');
    const name = bugId.slice(0, 8) + '_' + (i + 1) + '_' + String(img.name || 'evidencia.jpg').replace(/[^\w.\-]/g, '_');
    const file = folder.createFile(Utilities.newBlob(bytes, img.mimeType, name));
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e) {
      console.warn('No se pudo compartir la imagen por enlace (política del dominio): ' + e.message);
    }
    return { id: file.getId(), name: file.getName(), url: 'https://drive.google.com/thumbnail?id=' + file.getId() + '&sz=w1600' };
  });
}

function trashImages_(images) {
  (images || []).forEach(function (img) {
    try { DriveApp.getFileById(img.id).setTrashed(true); } catch (e) { /* ya no existe */ }
  });
}

/* =========================================================================
 * Utilidades
 * ========================================================================= */

function AppError_(code, message) {
  this.code = code;
  this.message = message;
  this.stack = new Error(message).stack;
}
AppError_.prototype = Object.create(Error.prototype);
AppError_.prototype.name = 'AppError';

function authorize_(token) {
  const expected = PropertiesService.getScriptProperties().getProperty(APP.PROPS.token);
  if (!expected) throw new AppError_('SETUP', 'Falta configurar el token. Ejecuta setup() en Apps Script.');
  if (token !== expected) throw new AppError_('UNAUTHORIZED', 'Token de acceso inválido.');
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(APP.LOCK_TIMEOUT_MS)) throw new AppError_('BUSY', 'El servidor está ocupado, intenta de nuevo.');
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

function generateToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function nowIso_() {
  return new Date().toISOString();
}

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
