/**
 * Configuración global de la app.
 *
 * `defaultApiUrl`: puedes pegar aquí la URL de tu Web App de Apps Script para que
 * todo el equipo la tenga por defecto (la URL NO es secreta). El token de acceso
 * NUNCA se escribe aquí: cada usuario lo ingresa en ⚙ Configuración y se guarda
 * solo en su navegador.
 */
export const APP_CONFIG = Object.freeze({
  defaultApiUrl: '',
  requestTimeoutMs: 60_000,

  storageKeys: Object.freeze({
    settings: 'qa-tracker:settings',
    theme: 'qa-tracker:theme',
    localDb: 'qa-tracker:db:v1',
  }),

  images: Object.freeze({
    maxSide: 1600,          // px del lado mayor tras comprimir
    quality: 0.82,          // calidad JPEG
    maxInputBytes: 20 * 1024 * 1024,
  }),
});
