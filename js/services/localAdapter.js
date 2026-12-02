/**
 * Adaptador de datos en localStorage ("modo local").
 * Permite usar/probar la app sin backend. Mismo contrato que remoteAdapter.
 */
import { APP_CONFIG } from '../config.js';
import { buildBug, buildSprint, normalizeSprintInput, patchBug } from '../domain/models.js';
import { nowISO } from '../utils/format.js';
import { uid } from '../utils/id.js';

const KEY = APP_CONFIG.storageKeys.localDb;

function read() {
  try {
    const db = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return { sprints: db?.sprints ?? [], bugs: db?.bugs ?? [] };
  } catch {
    return { sprints: [], bugs: [] };
  }
}

function write(db) {
  try {
    localStorage.setItem(KEY, JSON.stringify(db));
  } catch {
    throw new Error('El almacenamiento local está lleno. Elimina imágenes o conecta Google Sheets en ⚙ Configuración.');
  }
}

/** Lee, aplica la mutación y persiste de forma atómica. */
async function transaction(mutate) {
  const db = read();
  const result = mutate(db);
  write(db);
  return structuredClone(result);
}

const notFound = (what) => new Error(`${what} no encontrado.`);
const toLocalImage = ({ name, dataUrl }) => ({ id: uid(), name, url: dataUrl });

export function createLocalAdapter() {
  return {
    mode: 'local',

    loadAll: async () => read(),

    createSprint: (input) => transaction((db) => {
      const sprint = buildSprint(input, nowISO());
      db.sprints.push(sprint);
      return sprint;
    }),

    updateSprint: (id, input) => transaction((db) => {
      const sprint = db.sprints.find((s) => s.id === id);
      if (!sprint) throw notFound('Sprint');
      Object.assign(sprint, normalizeSprintInput(input), { updatedAt: nowISO() });
      return sprint;
    }),

    deleteSprint: (id) => transaction((db) => {
      db.sprints = db.sprints.filter((s) => s.id !== id);
      db.bugs = db.bugs.filter((b) => b.sprintId !== id);
      return { id };
    }),

    createBug: (input) => transaction((db) => {
      if (!db.sprints.some((s) => s.id === input.sprintId)) throw notFound('Sprint');
      const bug = buildBug(input, (input.newImages ?? []).map(toLocalImage), nowISO());
      db.bugs.push(bug);
      return bug;
    }),

    updateBug: (id, patch) => transaction((db) => {
      const index = db.bugs.findIndex((b) => b.id === id);
      if (index < 0) throw notFound('Bug');
      const current = db.bugs[index];
      let images = current.images;
      if (Array.isArray(patch.keepImageIds)) images = images.filter((img) => patch.keepImageIds.includes(img.id));
      if (patch.newImages?.length) images = [...images, ...patch.newImages.map(toLocalImage)];
      db.bugs[index] = patchBug(current, { ...patch, images }, nowISO());
      return db.bugs[index];
    }),

    deleteBug: (id) => transaction((db) => {
      db.bugs = db.bugs.filter((b) => b.id !== id);
      return { id };
    }),
  };
}
