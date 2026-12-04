/** Configuración de la conexión con Google Sheets (Apps Script). */
import { h } from '../utils/dom.js';
import { getSettings, saveSettings } from '../services/settings.js';
import { createRemoteAdapter } from '../services/repository.js';
import { loadData } from '../core/actions.js';
import { openModal } from './modal.js';
import { cancelButton, createFormAlert, field, setSubmitting, submitButton } from './formKit.js';
import { toast } from './toast.js';
import { ROLES } from '../domain/models.js';

// Acepta cuentas personales (/macros/s/…) y de Google Workspace (/a/macros/<dominio>/s/…)
const APPS_SCRIPT_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec\/?$/;

export function openSettings() {
  const current = getSettings();
  const apiUrl = h('input', { class: 'input', id: 'cfg-url', name: 'apiUrl', type: 'url', inputmode: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off', value: current.apiUrl });
  const token = h('input', { class: 'input', id: 'cfg-token', name: 'token', type: 'password', placeholder: 'Tu token personal', autocomplete: 'off', value: current.token });
  const alert = createFormAlert();

  const testButton = h('button', { class: 'btn btn--secondary', type: 'button' }, 'Probar conexión');

  let modal;
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'modal__body' },
      h('p', { class: 'text-muted' },
        'Ingresa el token personal que se te asignó para acceder a la herramienta. ',
        'Con él verás los sprints y los bugs, y podrás hacer las acciones que corresponden a tu rol.'),
      alert.el,
      field({ label: 'URL de conexión', control: apiUrl, hint: 'Termina en /exec.' }),
      field({ label: 'Token de acceso', control: token, hint: 'Es personal: te identifica y define lo que puedes hacer (QA o Dev). Pídelo al administrador; se recuerda en este navegador.' }),
    ),
    h('div', { class: 'modal__footer' },
      cancelButton(() => modal.close()),
      testButton,
      submitButton('Guardar y conectar'),
    ),
  );

  function readValues() {
    const values = { apiUrl: apiUrl.value.trim(), token: token.value.trim() };
    if (!APPS_SCRIPT_URL.test(values.apiUrl)) throw new Error('La URL de conexión no es válida. Revisa que esté completa y termine en /exec.');
    if (!values.token) throw new Error('Ingresa el token de acceso.');
    return values;
  }

  /** Devuelve el texto "Conectado como …" a partir del usuario que identifica el token. */
  async function test(values) {
    const { user } = await createRemoteAdapter({ url: values.apiUrl, token: values.token }).ping();
    if (!user) return 'Conexión correcta';
    return user.legacy
      ? 'Conectado con el token compartido antiguo (QA)'
      : `Conectado como ${user.name} (${ROLES[user.role] ?? user.role})`;
  }

  testButton.addEventListener('click', async () => {
    alert.hide();
    try {
      const values = readValues();
      testButton.classList.add('is-loading');
      toast(await test(values), { type: 'success' });
    } catch (err) {
      alert.show(err.message);
    } finally {
      testButton.classList.remove('is-loading');
    }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    alert.hide();
    let values;
    try {
      values = readValues();
    } catch (err) {
      alert.show(err.message);
      return;
    }
    setSubmitting(form, modal, true);
    try {
      const message = await test(values);
      saveSettings(values);
      setSubmitting(form, modal, false);
      modal.close();
      toast(message, { type: 'success' });
      loadData();
    } catch (err) {
      setSubmitting(form, modal, false);
      alert.show(err.message);
    }
  });

  modal = openModal({ title: 'Configuración', content: form, size: 'lg' });
  apiUrl.focus();
}
