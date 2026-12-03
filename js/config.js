/**
 * Configuración global de la app.
 *
 * `defaultApiUrl`: URL de la Web App de Apps Script (no es secreta), así el
 * equipo solo tiene que ingresar el token. El token de acceso NUNCA se escribe
 * aquí: cada usuario lo ingresa en ⚙ Configuración.
 *
 * Todos los datos (sprints, bugs, imágenes) viven en Google Sheets / Drive.
 * En el navegador solo se guarda el tema, la conexión (URL + token) y preferencias de vista.
 */
export const APP_CONFIG = Object.freeze({
  defaultApiUrl: 'https://script.google.com/a/macros/ayte.co/s/AKfycbz7Ts1Bs8wj1KuG3hpIxd1s-tLBY63qtjmeMQM-gtqBKzKVVIQmVQzV7_U3tCYmrFFE/exec',
  requestTimeoutMs: 60_000,
  /** Cada cuánto se traen los cambios de los demás (solo con la pestaña visible). */
  autoRefreshMs: 60_000,

  storageKeys: Object.freeze({
    settings: 'qa-tracker:settings',
    theme: 'qa-tracker:theme',
    preferences: 'qa-tracker:preferences',
  }),

  images: Object.freeze({
    maxSide: 1600,          // px del lado mayor tras comprimir
    quality: 0.82,          // calidad JPEG
    maxInputBytes: 20 * 1024 * 1024,
  }),
});
