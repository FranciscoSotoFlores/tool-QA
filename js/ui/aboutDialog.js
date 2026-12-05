/** Ventana "Acerca de": qué es la app, cómo funciona y quién la desarrolló. */
import { h, icon } from '../utils/dom.js';
import { openModal } from './modal.js';

const FEATURES = [
  ['list', 'Sprints y bugs', 'QA reporta cada bug con severidad, categoría, evidencias y el desarrollador responsable.'],
  ['board', 'Lista o tablero', 'Lista paginada o tablero Kanban por estado, con búsqueda y filtros.'],
  ['inbox', 'Mi bandeja', 'Lo que espera una acción tuya: al dev sus bugs por trabajar, a QA lo que debe verificar.'],
  ['users', 'Equipo', 'Carga de cada desarrollador y el seguimiento de QA, por sprint.'],
  ['send', 'Avisos por correo', 'Al asignar un bug, al enviarlo a verificación y al rechazar una corrección.'],
  ['report', 'Reporte en PDF', 'QA exporta los bugs de un período, con indicadores, gráficos y el detalle por sprint.'],
  ['history', 'Historial', 'Quién hizo qué y cuándo en cada bug, con observaciones y comentarios.'],
];

const SHORTCUTS = [['N', 'Nuevo bug (QA)'], ['/', 'Buscar'], ['Esc', 'Cerrar ventanas o limpiar la búsqueda']];

export function openAbout() {
  const content = h('div', { class: 'modal__body about' },
    h('div', { class: 'about__intro' },
      h('span', { class: 'brand__logo about__logo', 'aria-hidden': 'true' }, icon('bug')),
      h('p', {}, h('strong', {}, 'QA Tracker'),
        ' centraliza los bugs de cada sprint entre QA y desarrollo: desde que se reportan hasta que QA verifica la corrección.')),

    h('section', { class: 'about__section', 'aria-labelledby': 'about-features' },
      h('h3', { class: 'about__title', id: 'about-features' }, 'Qué puedes hacer'),
      h('ul', { class: 'about__features' }, FEATURES.map(([ic, title, text]) => h('li', {},
        h('span', { class: 'about__feature-icon', 'aria-hidden': 'true' }, icon(ic)),
        h('div', {}, h('strong', {}, title), h('p', {}, text)))))),

    h('section', { class: 'about__section', 'aria-labelledby': 'about-keys' },
      h('h3', { class: 'about__title', id: 'about-keys' }, 'Atajos de teclado'),
      h('dl', { class: 'about__keys' }, SHORTCUTS.map(([key, text]) => h('div', {},
        h('dt', {}, h('kbd', {}, key)), h('dd', {}, text))))),

    h('p', { class: 'about__credit' }, 'Developed by ', h('strong', {}, 'Francisco Soto')),
  );

  openModal({ title: 'Acerca de QA Tracker', content, size: 'md' });
}
