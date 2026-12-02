/** Configuración de la conexión con Google Sheets (Apps Script). */
import { h } from '../utils/dom.js';
import { getSettings, saveSettings } from '../services/settings.js';
import { createRemoteAdapter } from '../services/repository.js';
import { loadData } from '../core/actions.js';
import { openModal } from './modal.js';
import { cancelButton, createFormAlert, field, setSubmitting, submitButton } from './formKit.js';
import { toast } from './toast.js';

// Acepta cuentas personales (/macros/s/…) y de Google Workspace (/a/macros/<dominio>/s/…)
const APPS_SCRIPT_URL = /^https:\/\/script\.google\.com\/(?:a\/macros\/[\w.-]+|macros)\/s\/[\w-]+\/exec\/?$/;

export function openSettings() {
  const current = getSettings();
  const apiUrl = h('input', { class: 'input', id: 'cfg-url', name: 'apiUrl', type: 'url', inputmode: 'url', placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off', value: current.apiUrl });
  const token = h('input', { class: 'input', id: 'cfg-token', name: 'token', type: 'password', placeholder: 'Token generado por setup()', autocomplete: 'off', value: current.token });
  const alert = createFormAlert();

  const testButton = h('button', { class: 'btn btn--secondary', type: 'button' }, 'Probar conexión');

  let modal;
  const form = h('form', { class: 'form', novalidate: true },
    h('div', { class: 'modal__body' },
      h('p', { class: 'text-muted' },
        'Todos los datos (sprints, bugs y evidencias) se guardan en Google Sheets y Google Drive ',
        'a través de tu Web App de Apps Script.'),
      alert.el,
      field({ label: 'URL de la Web App', control: apiUrl, hint: 'Termina en /exec.' }),
      field({ label: 'Token de acceso', control: token, hint: 'Es la llave de acceso; se recuerda en este navegador para no pedirla cada vez.' }),
    ),
    h('div', { class: 'modal__footer' },
      cancelButton(() => modal.close()),
      testButton,
      submitButton('Guardar y conectar'),
    ),
  );

  function readValues() {
    const values = { apiUrl: apiUrl.value.trim(), token: token.value.trim() };
    if (!APPS_SCRIPT_URL.test(values.apiUrl)) throw new Error('La URL debe ser la de tu Web App de Apps Script y terminar en /exec.');
    if (!values.token) throw new Error('Ingresa el token de acceso.');
    return values;
  }

  async function test(values) {
    await createRemoteAdapter({ url: values.apiUrl, token: values.token }).ping();
  }

  testButton.addEventListener('click', async () => {
    alert.hide();
    try {
      const values = readValues();
      testButton.classList.add('is-loading');
      await test(values);
      toast('Conexión correcta', { type: 'success' });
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
      await test(values);
      saveSettings(values);
      setSubmitting(form, modal, false);
      modal.close();
      toast('Conectado a Google Sheets', { type: 'success' });
      loadData();
    } catch (err) {
      setSubmitting(form, modal, false);
      alert.show(err.message);
    }
  });

  modal = openModal({ title: 'Configuración', content: form, size: 'lg' });
  apiUrl.focus();
}
