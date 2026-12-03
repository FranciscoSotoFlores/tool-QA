/**
 * QA Tracker — Backend en Google Apps Script
 * ------------------------------------------------------------
 * Base de datos: la hoja de cálculo a la que está vinculado este script.
 *   - "Sprints":   id | name | startDate | endDate | createdAt | updatedAt
 *   - "Bugs":      id | sprintId | title | description | severity | resolved | images | createdAt | updatedAt
 *                  | resolvedAt | category | assignee | status | reopenCount | reportedBy
 *   - "Usuarios":  id | nombre | rol (QA/Dev) | activo (SI/NO) | tokenHash | tokenCreado | email
 *   - "Historial": id | bugId | at | userId | userName | userRole | action | fromStatus | toStatus | comment
 *   Las columnas nuevas se agregan siempre al FINAL y las hojas que falten se crean
 *   solas en la primera llamada: no hay que migrar nada a mano.
 * Imágenes: carpeta de Google Drive "QA Tracker - Evidencias".
 *
 * Acceso: cada persona tiene su propio token (menú "QA Tracker" de la hoja).
 * En la hoja solo se guarda el hash SHA-256 del token, nunca el token.
 *
 * Correos (desde la cuenta que implementa el script), a quien tenga email en "Usuarios":
 *   - QA asigna un bug a un dev        → al dev
 *   - el dev lo envía a verificación   → a QA
 *   - QA rechaza la corrección         → al dev asignado (con el motivo)
 * Los correos de las personas van en la hoja (no en este archivo, que es público en GitHub).
 *
 * API (POST, cuerpo JSON en texto plano):
 *   { "action": "bugs.create", "token": "…", "payload": { … } }
 * Respuesta:
 *   { "ok": true, "data": … }  |  { "ok": false, "error": { "code": "…", "message": "…" } }
 */

const APP = Object.freeze({
  SHEETS: {
    sprints: { name: 'Sprints', headers: ['id', 'name', 'startDate', 'endDate', 'createdAt', 'updatedAt'] },
    bugs: {
      name: 'Bugs',
      headers: ['id', 'sprintId', 'title', 'description', 'severity', 'resolved', 'images', 'createdAt', 'updatedAt',
        'resolvedAt', 'category', 'assignee', 'status', 'reopenCount', 'reportedBy'],
      normalize: normalizeBug_,
    },
    users: { name: 'Usuarios', headers: ['id', 'nombre', 'rol', 'activo', 'tokenHash', 'tokenCreado', 'email'] },
    history: { name: 'Historial', headers: ['id', 'bugId', 'at', 'userId', 'userName', 'userRole', 'action', 'fromStatus', 'toStatus', 'comment'] },
  },
  PROPS: { token: 'API_TOKEN', legacyDisabled: 'LEGACY_TOKEN_DISABLED', folderId: 'IMAGES_FOLDER_ID', appUrl: 'APP_URL' },
  FOLDER_NAME: 'QA Tracker - Evidencias',
  SEVERITIES: ['low', 'medium', 'high', 'critical'],
  DATE_FIELDS: ['startDate', 'endDate'],
  LIMITS: { sprintName: 80, bugTitle: 200, bugDescription: 20000, comment: 2000, imagesPerBug: 10, imageBytes: 8 * 1024 * 1024 },
  LOCK_TIMEOUT_MS: 20000,
});

const SEVERITY_LABELS = { low: 'Baja', medium: 'Media', high: 'Alta', critical: 'Crítica' };

/** Usuarios con los que se crea la hoja "Usuarios" la primera vez. Después se gestionan en la hoja. */
const INITIAL_USERS = [
  { name: 'Juan Pablo Jimenez Osorio', role: 'QA' },
  { name: 'Victor Manuel Toro', role: 'Dev' },
  { name: 'Daniel Fernando Gómez Ortiz', role: 'Dev' },
  { name: 'Henry Mogollon', role: 'Dev' },
  { name: 'Francisco Soto', role: 'Dev' },
];

/** Categorías de bug. Edita aquí y publica una nueva versión: la app se actualiza sola. */
const CATEGORIES = [
  { value: 'frontend', label: 'Frontend' },
  { value: 'backend', label: 'Backend' },
  { value: 'database', label: 'Base de datos' },
  { value: 'api', label: 'API / Integraciones' },
  { value: 'ui', label: 'UI / UX' },
  { value: 'infra', label: 'Infraestructura / DevOps' },
  { value: 'other', label: 'Otro' },
];

/* =========================================================================
 * Flujo de trabajo
 * ========================================================================= */

const STATUSES = { pending: 'Pendiente', in_progress: 'En progreso', in_review: 'Por verificar', resolved: 'Resuelto' };

/**
 * Transiciones permitidas. `comment`: none | optional | required.
 * `reopen`: suma 1 al contador de reaperturas (el bug volvió de QA).
 */
const TRANSITIONS = {
  start: { roles: ['dev'], from: ['pending'], to: 'in_progress', comment: 'none' },
  submit: { roles: ['dev'], from: ['pending', 'in_progress'], to: 'in_review', comment: 'optional' },
  approve: { roles: ['qa'], from: ['pending', 'in_progress', 'in_review'], to: 'resolved', comment: 'optional' },
  reject: { roles: ['qa'], from: ['in_review'], to: 'pending', comment: 'required', reopen: true },
  reopen: { roles: ['qa'], from: ['resolved'], to: 'pending', comment: 'required', reopen: true },
};

/* =========================================================================
 * Configuración inicial y menú de la hoja
 * ========================================================================= */

function setup() {
  const ss = getSpreadsheet_();
  Object.keys(APP.SHEETS).forEach(function (key) { ensureSheet_(ss, APP.SHEETS[key], key); });

  const defaultSheet = ss.getSheetByName('Hoja 1') || ss.getSheetByName('Sheet1');
  if (defaultSheet && defaultSheet.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(defaultSheet);

  const folder = getImagesFolder_();
  Logger.log('✅ Configuración completada.');
  Logger.log('📁 Carpeta de evidencias: ' + folder.getUrl());
  Logger.log('✉️ Correos disponibles hoy: ' + MailApp.getRemainingDailyQuota() + ' (llena la columna "email" de la hoja Usuarios).');
  Logger.log('👤 Genera el token de cada persona desde la hoja: menú QA Tracker → Generar token.');
}

function onOpen() {
  SpreadsheetApp.getUi().createMenu('QA Tracker')
    .addItem('Generar token para el usuario seleccionado', 'generarTokenUsuario')
    .addItem('Revocar token del usuario seleccionado', 'revocarTokenUsuario')
    .addSeparator()
    .addItem('Desactivar token compartido (antiguo)', 'desactivarTokenCompartido')
    .addItem('Reactivar token compartido (antiguo)', 'reactivarTokenCompartido')
    .addSeparator()
    .addItem('Crear o reparar hojas', 'setup')
    .addToUi();
}

/** Genera (o regenera) el token de la persona de la fila seleccionada en "Usuarios". */
function generarTokenUsuario() {
  const ui = SpreadsheetApp.getUi();
  const target = selectedUserRow_(ui);
  if (!target) return;
  const user = target.user;
  if (user.tokenHash) {
    const answer = ui.alert('Regenerar token',
      user.nombre + ' ya tiene un token. Si generas uno nuevo, el anterior deja de funcionar. ¿Continuar?', ui.ButtonSet.YES_NO);
    if (answer !== ui.Button.YES) return;
  }
  const token = generateToken_();
  user.id = user.id || Utilities.getUuid();
  user.activo = 'SI';
  user.tokenHash = sha256_(token);
  user.tokenCreado = nowIso_();
  target.table.write(target.row, user);
  showToken_(user.nombre, token);
}

function revocarTokenUsuario() {
  const ui = SpreadsheetApp.getUi();
  const target = selectedUserRow_(ui);
  if (!target) return;
  target.user.tokenHash = '';
  target.user.tokenCreado = '';
  target.table.write(target.row, target.user);
  ui.alert('Token revocado', target.user.nombre + ' ya no puede entrar hasta que le generes uno nuevo.', ui.ButtonSet.OK);
}

function desactivarTokenCompartido() {
  PropertiesService.getScriptProperties().setProperty(APP.PROPS.legacyDisabled, 'true');
  SpreadsheetApp.getUi().alert('Listo: el token compartido antiguo ya no da acceso. Cada persona debe usar su propio token.');
}

function reactivarTokenCompartido() {
  PropertiesService.getScriptProperties().deleteProperty(APP.PROPS.legacyDisabled);
  SpreadsheetApp.getUi().alert('El token compartido antiguo vuelve a dar acceso (con permisos de QA).');
}

function selectedUserRow_(ui) {
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== APP.SHEETS.users.name) {
    ui.alert('Abre la hoja "' + APP.SHEETS.users.name + '" y haz clic en la fila de la persona.');
    return null;
  }
  const row = sheet.getActiveRange().getRow();
  const table = table_('users');
  const user = row >= 2 ? table.read(row) : null;
  if (!user || !user.nombre.trim()) {
    ui.alert('Selecciona una fila con el nombre de la persona (desde la fila 2).');
    return null;
  }
  return { table: table, row: row, user: user };
}

function showToken_(name, token) {
  const html = HtmlService.createHtmlOutput(
    '<div style="font:13px/1.5 Arial,sans-serif">' +
    '<p>Token de <b>' + escapeHtml_(name) + '</b>. Cópialo ahora: <b>no se volverá a mostrar</b>.</p>' +
    '<input id="t" readonly value="' + token + '" onclick="this.select()" style="width:100%;box-sizing:border-box;padding:8px;font-family:monospace">' +
    '<p><button onclick="var i=document.getElementById(\'t\');i.select();document.execCommand(\'copy\');this.textContent=\'Copiado ✓\'">Copiar</button></p>' +
    '<p style="color:#666">Envíaselo por un canal privado. Se pega en ⚙ Configuración de la app.</p></div>'
  ).setWidth(480).setHeight(230);
  SpreadsheetApp.getUi().showModalDialog(html, 'Token generado');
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
    ensureSchema_();
    const user = authenticate_(request.token);

    const handler = ROUTES[request.action];
    if (!handler) throw new AppError_('NOT_FOUND', 'Acción no soportada: ' + request.action);
    outbox_ = [];
    const data = handler(request.payload || {}, user);
    // Los correos se envían después de guardar y fuera del bloqueo: si fallan, el cambio ya está hecho.
    sendOutbox_(resolveAppUrl_(request.appUrl));
    return json_({ ok: true, data: data });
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
  ping: function (p, user) {
    return { status: 'ok', time: new Date().toISOString(), user: publicUser_(user) };
  },

  bootstrap: function (p, user) {
    return {
      me: publicUser_(user),
      sprints: table_('sprints').all(),
      bugs: table_('bugs').all(),
      catalog: buildCatalog_(),
    };
  },

  'sprints.create': function (p, user) {
    requireRole_(user, 'qa');
    return withLock_(function () {
      const now = nowIso_();
      const sprint = Object.assign({ id: Utilities.getUuid() }, validateSprint_(p), { createdAt: now, updatedAt: now });
      table_('sprints').insert(sprint);
      return sprint;
    });
  },

  'sprints.update': function (p, user) {
    requireRole_(user, 'qa');
    return withLock_(function () {
      const sprints = table_('sprints');
      const current = sprints.get(requireId_(p.id));
      if (!current) throw new AppError_('NOT_FOUND', 'Sprint no encontrado.');
      const sprint = Object.assign({}, current, validateSprint_(p), { updatedAt: nowIso_() });
      sprints.update(sprint);
      return sprint;
    });
  },

  'sprints.delete': function (p, user) {
    requireRole_(user, 'qa');
    const id = requireId_(p.id);
    return withLock_(function () {
      const removed = table_('bugs').removeWhere(function (bug) { return bug.sprintId === id; });
      removed.forEach(function (bug) { trashImages_(bug.images); });
      const removedIds = removed.map(function (bug) { return bug.id; });
      if (removedIds.length) table_('history').removeWhere(function (h) { return removedIds.indexOf(h.bugId) !== -1; });
      table_('sprints').remove(id);
      return { id: id };
    });
  },

  'bugs.create': function (p, user) {
    requireRole_(user, 'qa');
    const data = validateBug_(p, '', activeNames_('dev'));
    const sprintId = requireId_(p.sprintId);
    const uploads = p.newImages || [];
    if (uploads.length > APP.LIMITS.imagesPerBug) throw new AppError_('VALIDATION', 'Máximo ' + APP.LIMITS.imagesPerBug + ' imágenes por bug.');

    return withLock_(function () {
      if (!table_('sprints').get(sprintId)) throw new AppError_('NOT_FOUND', 'Sprint no encontrado.');
      const id = Utilities.getUuid();
      const now = nowIso_();
      const bug = Object.assign({ id: id, sprintId: sprintId }, data, {
        status: 'pending', // todo bug nace pendiente
        resolved: false,
        reopenCount: 0,
        reportedBy: user.name,
        images: saveImages_(uploads, id),
        createdAt: now,
        updatedAt: now,
        resolvedAt: '',
      });
      table_('bugs').insert(bug);
      logHistory_(bug, user, 'created', { to: 'pending', comment: bug.assignee ? 'Asignado a ' + bug.assignee : '' });
      if (bug.assignee) notify_('assigned', bug, user);
      return bug;
    });
  },

  'bugs.update': function (p, user) {
    requireRole_(user, 'qa');
    return withLock_(function () {
      const bugs = table_('bugs');
      const current = bugs.get(requireId_(p.id));
      if (!current) throw new AppError_('NOT_FOUND', 'Bug no encontrado.');

      const merged = Object.assign({}, current);
      const editing = BUG_EDITABLE.filter(function (k) { return k in p; });
      editing.forEach(function (k) { merged[k] = p[k]; });
      if (editing.length) Object.assign(merged, validateBug_(merged, current.assignee, activeNames_('dev')));

      let imagesChanged = false;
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
        imagesChanged = removed.length > 0 || uploads.length > 0;
      }

      merged.updatedAt = nowIso_();
      bugs.update(merged);

      const changed = BUG_EDITABLE.filter(function (k) { return k !== 'assignee' && merged[k] !== current[k]; })
        .map(function (k) { return FIELD_LABELS[k]; });
      if (imagesChanged) changed.push('evidencias');
      if (changed.length) logHistory_(merged, user, 'edited', { comment: 'Cambió: ' + changed.join(', ') });
      if (merged.assignee !== current.assignee) {
        logHistory_(merged, user, 'assigned', { comment: merged.assignee ? 'Asignado a ' + merged.assignee : 'Sin asignar' });
        if (merged.assignee) notify_('assigned', merged, user);
      }
      return merged;
    });
  },

  'bugs.delete': function (p, user) {
    requireRole_(user, 'qa');
    const id = requireId_(p.id);
    return withLock_(function () {
      const bugs = table_('bugs');
      const bug = bugs.get(id);
      if (bug) {
        trashImages_(bug.images);
        bugs.remove(id);
        table_('history').removeWhere(function (h) { return h.bugId === id; });
      }
      return { id: id };
    });
  },

  /** Cambio de estado según el flujo y el rol. Devuelve el bug y el evento del historial. */
  'bugs.transition': function (p, user) {
    const rule = TRANSITIONS[p.action];
    if (!rule) throw new AppError_('VALIDATION', 'Acción de estado inválida.');
    if (rule.roles.indexOf(user.role) === -1) throw new AppError_('FORBIDDEN', 'Tu rol no permite esta acción.');
    const comment = rule.comment === 'none' ? '' : cleanComment_(p.comment);
    if (rule.comment === 'required' && !comment) throw new AppError_('VALIDATION', 'Debes indicar el motivo.');

    return withLock_(function () {
      const bugs = table_('bugs');
      const bug = bugs.get(requireId_(p.id));
      if (!bug) throw new AppError_('NOT_FOUND', 'Bug no encontrado.');
      if (rule.from.indexOf(bug.status) === -1) {
        throw new AppError_('CONFLICT', 'El bug ya está "' + STATUSES[bug.status] + '". Recarga para ver su estado actual.');
      }
      if (user.role === 'dev' && !bug.assignee) {
        throw new AppError_('FORBIDDEN', 'Este bug aún no está asignado. QA debe asignarlo antes de trabajarlo.');
      }
      if (user.role === 'dev' && bug.assignee !== user.name) {
        throw new AppError_('FORBIDDEN', 'Este bug está asignado a ' + bug.assignee + '.');
      }

      const now = nowIso_();
      const updated = Object.assign({}, bug, {
        status: rule.to,
        resolved: rule.to === 'resolved',
        resolvedAt: rule.to === 'resolved' ? now : '',
        updatedAt: now,
      });
      if (rule.reopen) updated.reopenCount = (bug.reopenCount || 0) + 1;

      bugs.update(updated);
      const entry = logHistory_(updated, user, p.action, { from: bug.status, to: rule.to, comment: comment });
      if (p.action === 'submit' || p.action === 'reject') notify_(p.action, updated, user, comment);
      return { bug: updated, entry: entry };
    });
  },

  'bugs.comment': function (p, user) {
    const comment = cleanComment_(p.comment);
    if (!comment) throw new AppError_('VALIDATION', 'Escribe un comentario.');
    return withLock_(function () {
      const bug = table_('bugs').get(requireId_(p.id));
      if (!bug) throw new AppError_('NOT_FOUND', 'Bug no encontrado.');
      return { entry: logHistory_(bug, user, 'comment', { comment: comment }) };
    });
  },

  'history.list': function (p) {
    const bugId = requireId_(p.bugId);
    return table_('history').all()
      .filter(function (h) { return h.bugId === bugId; })
      .sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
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
const FIELD_LABELS = { title: 'título', description: 'descripción', severity: 'severidad', category: 'categoría', assignee: 'asignado' };

/** `keepAssignee`: dev ya asignado que se acepta aunque haya salido de la lista. */
function validateBug_(p, keepAssignee, developers) {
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
  if (!CATEGORIES.some(function (c) { return c.value === category; })) {
    throw new AppError_('VALIDATION', 'Selecciona una categoría válida.');
  }
  if (assignee && assignee !== keepAssignee && developers.indexOf(assignee) === -1) {
    throw new AppError_('VALIDATION', 'El desarrollador asignado no existe en la lista.');
  }
  return { title: title, description: description, severity: severity, category: category, assignee: assignee };
}

function cleanComment_(value) {
  const text = String(value || '').trim();
  if (text.length > APP.LIMITS.comment) throw new AppError_('VALIDATION', 'Comentario demasiado largo (máx. ' + APP.LIMITS.comment + ' caracteres).');
  return text;
}

function requireId_(id) {
  if (!id || typeof id !== 'string') throw new AppError_('VALIDATION', 'Identificador requerido.');
  return id;
}

/* =========================================================================
 * Usuarios, autenticación e historial
 * ========================================================================= */

function getUsers_() {
  return table_('users').all().map(function (u) {
    return {
      id: u.id,
      name: u.nombre.trim(),
      role: u.rol.trim().toLowerCase() === 'qa' ? 'qa' : 'dev',
      active: !/^(no|false|0)$/i.test(u.activo.trim()),
      tokenHash: u.tokenHash,
      email: EMAIL_RE.test(u.email.trim()) ? u.email.trim() : '',
    };
  }).filter(function (u) { return u.name; });
}

function activeNames_(role) {
  return getUsers_()
    .filter(function (u) { return u.active && u.role === role; })
    .map(function (u) { return u.name; });
}

function buildCatalog_() {
  return { developers: activeNames_('dev'), qa: activeNames_('qa'), categories: CATEGORIES };
}

/** Identifica a la persona por su token. El token compartido antiguo entra como QA mientras esté activo. */
function authenticate_(token) {
  if (!token || typeof token !== 'string') throw new AppError_('UNAUTHORIZED', 'Falta el token de acceso.');
  const hash = sha256_(token);
  const user = getUsers_().filter(function (u) { return u.tokenHash && u.tokenHash === hash; })[0];
  if (user) {
    if (!user.active) throw new AppError_('UNAUTHORIZED', 'Tu acceso está desactivado. Habla con el administrador.');
    return { id: user.id, name: user.name, role: user.role, legacy: false };
  }

  const props = PropertiesService.getScriptProperties();
  const legacy = props.getProperty(APP.PROPS.token);
  if (legacy && token === legacy && props.getProperty(APP.PROPS.legacyDisabled) !== 'true') {
    return { id: 'legacy', name: 'Token compartido', role: 'qa', legacy: true };
  }
  throw new AppError_('UNAUTHORIZED', 'Token de acceso inválido o revocado.');
}

function publicUser_(user) {
  return { id: user.id, name: user.name, role: user.role, legacy: user.legacy === true };
}

function requireRole_(user, role) {
  if (user.role !== role) throw new AppError_('FORBIDDEN', 'Solo QA puede realizar esta acción.');
}

function logHistory_(bug, user, action, extra) {
  const entry = {
    id: Utilities.getUuid(),
    bugId: bug.id,
    at: nowIso_(),
    userId: user.id,
    userName: user.name,
    userRole: user.role,
    action: action,
    fromStatus: extra.from || '',
    toStatus: extra.to || '',
    comment: extra.comment || '',
  };
  table_('history').insert(entry);
  return entry;
}

/** Bugs antiguos (sin columna status) derivan su estado de "resolved". */
function normalizeBug_(bug) {
  if (!STATUSES[bug.status]) bug.status = bug.resolved ? 'resolved' : 'pending';
  bug.resolved = bug.status === 'resolved';
  bug.reopenCount = Number(bug.reopenCount) || 0;
  return bug;
}

/* =========================================================================
 * Notificaciones por correo
 * ========================================================================= */

const EMAIL_RE = /^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;

/** Notificaciones pendientes de la petición actual (se envían al final de doPost). */
let outbox_ = [];

const MAIL_TEMPLATES = {
  assigned: {
    subject: 'Te asignaron un bug',
    intro: function (n) { return n.actor.name + ' te asignó este bug.'; },
    accent: '#2370cd',
    noteLabel: '',
  },
  submit: {
    subject: 'Bug por verificar',
    intro: function (n) { return n.actor.name + ' corrigió este bug y lo envió a verificación de QA.'; },
    accent: '#c2489b',
    noteLabel: 'Observación del desarrollador',
  },
  reject: {
    subject: 'Corrección rechazada',
    intro: function (n) { return n.actor.name + ' rechazó la corrección. El bug volvió a Pendiente.'; },
    accent: '#dc3c3d',
    noteLabel: 'Motivo del rechazo',
  },
};

function notify_(type, bug, actor, comment) {
  outbox_.push({ type: type, bug: Object.assign({}, bug), actor: actor, comment: comment || '' });
}

/** QA (para "por verificar") o el dev asignado. Nunca a quien hizo la acción. */
function recipientsFor_(n, users) {
  return users
    .filter(function (u) {
      if (!u.active || !u.email || u.id === n.actor.id) return false;
      return n.type === 'submit' ? u.role === 'qa' : u.name === n.bug.assignee;
    })
    .map(function (u) { return u.email; });
}

function sendOutbox_(appUrl) {
  if (!outbox_.length) return;
  const queue = outbox_;
  outbox_ = [];
  try {
    const users = getUsers_();
    queue.forEach(function (n) {
      try {
        const to = recipientsFor_(n, users);
        if (!to.length) return;
        const sprint = table_('sprints').get(n.bug.sprintId);
        const mail = buildMail_(n, sprint ? sprint.name : '', appUrl);
        MailApp.sendEmail({ to: to.join(','), subject: mail.subject, body: mail.text, htmlBody: mail.html, name: 'QA Tracker' });
      } catch (e) {
        console.warn('No se pudo enviar el correo (' + n.type + '): ' + e.message);
      }
    });
  } catch (e) {
    console.warn('No se pudieron enviar las notificaciones: ' + e.message);
  }
}

/**
 * Enlace a la app: propiedad APP_URL del script o, si no existe, la dirección
 * desde la que se usa la app, solo si es de GitHub Pages (evita enlaces arbitrarios).
 */
function resolveAppUrl_(url) {
  const fixed = PropertiesService.getScriptProperties().getProperty(APP.PROPS.appUrl);
  if (fixed) return fixed;
  return typeof url === 'string' && /^https:\/\/[a-z0-9-]+\.github\.io\/[^\s#?"'<>]*$/i.test(url) ? url : '';
}

function buildMail_(n, sprintName, appUrl) {
  const t = MAIL_TEMPLATES[n.type];
  const bug = n.bug;
  const title = String(bug.title).replace(/\s+/g, ' ');
  const category = (CATEGORIES.filter(function (c) { return c.value === bug.category; })[0] || {}).label || bug.category || '—';
  const link = appUrl ? appUrl + '#bug/' + encodeURIComponent(bug.id) : '';
  const excerpt = toPlain_(bug.description).slice(0, 500);
  const fields = [
    ['Sprint', sprintName || '—'],
    ['Severidad', SEVERITY_LABELS[bug.severity] || bug.severity],
    ['Categoría', category],
    ['Asignado a', bug.assignee || 'Sin asignar'],
  ];
  if (bug.reopenCount > 0) fields.push(['Veces reabierto', String(bug.reopenCount)]);

  const subject = '[QA Tracker] ' + t.subject + ': ' + (title.length > 120 ? title.slice(0, 117) + '…' : title);

  const text = [t.intro(n), '', title, '']
    .concat(fields.map(function (f) { return f[0] + ': ' + f[1]; }))
    .concat(n.comment ? ['', t.noteLabel + ':', n.comment] : [])
    .concat(excerpt ? ['', 'Descripción:', excerpt] : [])
    .concat(link ? ['', 'Ver bug: ' + link] : [])
    .join('\n');

  const esc = escapeHtml_;
  const html =
    '<div style="font:14px/1.5 Arial,Helvetica,sans-serif;color:#191919;max-width:560px">' +
    '<p style="margin:0 0 12px">' + esc(t.intro(n)) + '</p>' +
    '<div style="border:1px solid #e4e4e7;border-top:4px solid ' + t.accent + ';border-radius:10px;padding:16px">' +
    '<h2 style="margin:0 0 12px;font-size:18px">' + esc(title) + '</h2>' +
    '<table style="border-collapse:collapse;font-size:13px">' +
    fields.map(function (f) {
      return '<tr><td style="padding:2px 16px 2px 0;color:#5f5f66">' + esc(f[0]) + '</td><td style="padding:2px 0">' + esc(f[1]) + '</td></tr>';
    }).join('') +
    '</table>' +
    (n.comment
      ? '<p style="margin:16px 0 4px;font-size:12px;font-weight:bold;color:#5f5f66;text-transform:uppercase">' + esc(t.noteLabel) + '</p>' +
        '<div style="white-space:pre-wrap;border-left:3px solid ' + t.accent + ';background:#f2f2f4;padding:8px 12px">' + esc(n.comment) + '</div>'
      : '') +
    (excerpt
      ? '<p style="margin:16px 0 4px;font-size:12px;font-weight:bold;color:#5f5f66;text-transform:uppercase">Descripción</p>' +
        '<div style="white-space:pre-wrap;color:#5f5f66;font-size:13px">' + esc(excerpt) + '</div>'
      : '') +
    (link
      ? '<p style="margin:20px 0 0"><a href="' + esc(link) + '" style="background:#2370cd;color:#fff;text-decoration:none;padding:10px 16px;border-radius:8px;display:inline-block">Ver bug</a></p>'
      : '') +
    '</div>' +
    '<p style="margin:12px 0 0;font-size:12px;color:#85858c">Notificación automática de QA Tracker.</p>' +
    '</div>';

  return { subject: subject, text: text, html: html };
}

/** Descripción (texto con listas) → texto plano compacto. */
function toPlain_(text) {
  return String(text || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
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

  function toObj(row) {
    const obj = toObject_(def.headers, row);
    return def.normalize ? def.normalize(obj) : obj;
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
    write: write,
    read: function (rowIndex) {
      return toObj(sheet.getRange(rowIndex, 1, 1, width).getValues()[0]);
    },
    all: function () {
      return rows().filter(function (r) { return r[0] || r[1]; }).map(toObj);
    },
    get: function (id) {
      const row = findRow(id);
      return row < 0 ? null : toObj(sheet.getRange(row, 1, 1, width).getValues()[0]);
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
     * Seguro frente a escrituras concurrentes porque se ejecuta dentro de withLock_().
     * Devuelve los objetos eliminados.
     */
    removeWhere: function (predicate) {
      const data = rows();
      const kept = [];
      const removed = [];
      data.forEach(function (row) {
        if (!row[0]) return; // descarta filas vacías intermedias
        const obj = toObj(row);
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

/** Crea la hoja si falta (con encabezados) y, si es "Usuarios" recién creada, la llena. */
function ensureSheet_(ss, def, key) {
  const existing = ss.getSheetByName(def.name);
  const sheet = existing || ss.insertSheet(def.name);
  sheet.getRange(1, 1, sheet.getMaxRows(), def.headers.length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, def.headers.length).setValues([def.headers]).setFontWeight('bold');
  sheet.setFrozenRows(1);
  if (!existing && key === 'users') seedUsers_(sheet);
  return sheet;
}

function seedUsers_(sheet) {
  const rows = INITIAL_USERS.map(function (u) { return [Utilities.getUuid(), u.name, u.role, 'SI', '', '', '']; });
  sheet.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
  const max = sheet.getMaxRows() - 1;
  sheet.getRange(2, 3, max, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['QA', 'Dev'], true).build());
  sheet.getRange(2, 4, max, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(['SI', 'NO'], true).build());
}

/** Crea en caliente las hojas nuevas (Usuarios, Historial) tras actualizar el script. */
function ensureSchema_() {
  const ss = getSpreadsheet_();
  const missing = ['users', 'history'].filter(function (k) { return !ss.getSheetByName(APP.SHEETS[k].name); });
  if (!missing.length) return;
  withLock_(function () {
    missing.forEach(function (k) {
      if (!ss.getSheetByName(APP.SHEETS[k].name)) ensureSheet_(ss, APP.SHEETS[k], k);
    });
  });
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

function sha256_(text) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 0xff).toString(16)).slice(-2); })
    .join('');
}

function generateToken_() {
  return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
}

function escapeHtml_(text) {
  return String(text).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function nowIso_() {
  return new Date().toISOString();
}

function json_(body) {
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}
