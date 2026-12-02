/**
 * Detalle de un bug: datos, evidencias, acciones del flujo según el rol e
 * historial de actividad con comentarios. Se mantiene sincronizado con el
 * store mientras está abierto (si el bug cambia, se repinta).
 */
import { h, icon } from '../utils/dom.js';
import { formatDateTime } from '../utils/format.js';
import { renderRichText } from '../utils/richText.js';
import { store } from '../core/store.js';
import { getBugById, isQa } from '../core/selectors.js';
import { commentBug, loadHistory } from '../core/actions.js';
import { bugStatus, getAvailableTransitions, getStatus, LIMITS, ROLES } from '../domain/models.js';
import { openModal } from './modal.js';
import { openLightbox } from './lightbox.js';
import { categoryBadge, severityBadge, statusBadge } from './badges.js';
import { createFormAlert } from './formKit.js';
import { runTransition } from './transitionDialog.js';

/** replaceChildren ignorando los hijos condicionales vacíos (false/null). */
const fill = (el, ...children) => el.replaceChildren(...children.filter(Boolean));

/** Frase de cada tipo de evento del historial. */
const ACTIVITY = Object.freeze({
  created: { icon: 'bug', text: 'reportó el bug' },
  edited: { icon: 'edit', text: 'editó el bug' },
  assigned: { icon: 'user', text: 'cambió la asignación' },
  start: { icon: 'play', text: 'empezó a trabajar en el bug' },
  submit: { icon: 'send', text: 'lo envió a verificación de QA' },
  approve: { icon: 'check', text: 'lo aprobó como resuelto' },
  reject: { icon: 'x', text: 'rechazó la corrección' },
  reopen: { icon: 'refresh', text: 'reabrió el bug' },
  comment: { icon: 'message', text: 'comentó' },
});

function activityItem(entry) {
  const meta = ACTIVITY[entry.action] ?? { icon: 'history', text: entry.action };
  const statusChange = entry.fromStatus && entry.toStatus && entry.fromStatus !== entry.toStatus;
  return h('li', { class: `timeline__item timeline__item--${entry.action}` },
    h('span', { class: 'timeline__icon', 'aria-hidden': 'true' }, icon(meta.icon)),
    h('div', { class: 'timeline__body' },
      h('p', { class: 'timeline__text' },
        h('strong', {}, entry.userName || 'Alguien'),
        entry.userRole && h('span', { class: 'timeline__role' }, ` · ${ROLES[entry.userRole] ?? entry.userRole}`),
        ` ${meta.text}`,
        statusChange && h('span', { class: 'timeline__status' },
          ` (${getStatus(entry.fromStatus).label} → ${getStatus(entry.toStatus).label})`),
      ),
      entry.comment && h('p', { class: 'timeline__comment' }, entry.comment),
      h('time', { class: 'timeline__time', datetime: entry.at }, formatDateTime(entry.at)),
    ),
  );
}

/**
 * @param {string} bugId
 * @param {{ sprintName: string, categoryLabel: string, onEdit: Function, onDelete: Function }} handlers
 */
export function openBugDetail(bugId, { sprintName, categoryLabel, onEdit, onDelete }) {
  let bug = getBugById(store.get(), bugId);
  if (!bug) return;

  const badges = h('div', { class: 'detail-badges' });
  const dates = h('dl', { class: 'detail-dates' });
  const footer = h('div', { class: 'modal__footer' });

  /* Actividad ------------------------------------------------------------ */
  let history = null; // null = cargando
  const timeline = h('ol', { class: 'timeline', 'aria-live': 'polite' });

  function renderTimeline(error) {
    if (error) {
      timeline.replaceChildren(h('li', { class: 'timeline__empty' }, `No se pudo cargar la actividad: ${error}`));
    } else if (!history) {
      timeline.replaceChildren(...[1, 2].map(() => h('li', {}, h('div', { class: 'skeleton', style: 'height:2.5rem' }))));
    } else if (!history.length) {
      timeline.replaceChildren(h('li', { class: 'timeline__empty' }, 'Sin actividad registrada (bug anterior al historial).'));
    } else {
      timeline.replaceChildren(...history.map(activityItem));
    }
  }

  const addEntry = (entry) => {
    if (!entry || !history) return;
    history = [...history, entry];
    renderTimeline();
  };

  const commentInput = h('textarea', {
    class: 'textarea', name: 'comment', rows: 2, maxlength: LIMITS.comment,
    placeholder: 'Escribe un comentario…', 'aria-label': 'Nuevo comentario',
  });
  const commentAlert = createFormAlert();
  const commentButton = h('button', { class: 'btn btn--secondary btn--sm', type: 'submit' }, icon('message'), 'Comentar');
  const commentForm = h('form', { class: 'comment-form', novalidate: true }, commentAlert.el, commentInput,
    h('div', { class: 'comment-form__actions' }, commentButton));

  commentForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = commentInput.value.trim();
    if (!text) return commentInput.focus();
    commentAlert.hide();
    commentButton.classList.add('is-loading');
    commentButton.disabled = commentInput.disabled = true;
    try {
      addEntry(await commentBug(bug.id, text));
      commentInput.value = '';
    } catch (err) {
      commentAlert.show(err.message);
    } finally {
      commentButton.classList.remove('is-loading');
      commentButton.disabled = commentInput.disabled = false;
    }
  });

  /* Partes que dependen del bug (se repintan si cambia) ------------------- */
  let modal;
  const close = (fn) => () => { modal.close(); fn(bug); };

  function renderBug() {
    const status = bugStatus(bug);
    fill(badges, statusBadge(status), severityBadge(bug.severity), categoryBadge(categoryLabel),
      h('span', { class: 'badge badge--neutral' }, sprintName),
      bug.reopenCount > 0 && h('span', { class: 'badge badge--danger', title: 'Veces que QA lo devolvió' },
        icon('refresh'), `Reabierto ×${bug.reopenCount}`));

    dates.replaceChildren(
      h('div', {}, h('dt', {}, 'Asignado a'), h('dd', {}, bug.assignee || 'Sin asignar')),
      h('div', {}, h('dt', {}, 'Reportado por'), h('dd', {}, bug.reportedBy || '—')),
      h('div', {}, h('dt', {}, 'Reportado'), h('dd', {}, formatDateTime(bug.createdAt))),
      h('div', {}, h('dt', {}, 'Actualizado'), h('dd', {}, formatDateTime(bug.updatedAt))),
      h('div', {}, h('dt', {}, 'Resuelto'), h('dd', {}, status === 'resolved' ? formatDateTime(bug.resolvedAt) : '—')),
    );

    const state = store.get();
    const busy = state.pendingIds.has(bug.id);
    const transitions = getAvailableTransitions(bug, state.me);
    fill(footer,
      isQa(state) && h('button', { class: 'btn btn--danger-ghost', type: 'button', onclick: close(onDelete) }, icon('trash'), 'Eliminar'),
      h('span', { class: 'spacer' }),
      isQa(state) && h('button', { class: 'btn btn--secondary', type: 'button', onclick: close(onEdit) }, icon('edit'), 'Editar'),
      ...transitions.map((t) => h('button', {
        class: `btn btn--${t.tone}${busy ? ' is-loading' : ''}`, type: 'button', disabled: busy,
        dataset: { transition: t.key },
        onclick: async () => addEntry(await runTransition(bug, t)),
      }, icon(t.icon), t.label)),
      !transitions.length && !isQa(state) && h('p', { class: 'text-muted modal__note' },
        bug.assignee && bug.assignee !== state.me?.name ? `Asignado a ${bug.assignee}.` : 'Sin acciones disponibles en este estado.'),
    );
    modal?.dialog.querySelector('.modal__title')?.replaceChildren(bug.title);
  }

  const gallery = bug.images?.length > 0 && h('section', { class: 'detail-section' },
    h('h3', { class: 'detail-section__title' }, `Evidencias (${bug.images.length})`),
    h('ul', { class: 'thumb-grid' }, bug.images.map((img, i) => h('li', { class: 'thumb' },
      h('button', { class: 'thumb__btn', type: 'button', 'aria-label': `Ampliar ${img.name}`, onclick: () => openLightbox(bug.images, i) },
        h('img', { src: img.url, alt: img.name ?? '', loading: 'lazy', referrerpolicy: 'no-referrer' }))))),
  );

  const description = bug.description?.trim()
    ? h('div', { class: 'rich-text' }, renderRichText(bug.description))
    : h('p', { class: 'text-muted' }, 'Sin descripción.');

  renderBug();
  renderTimeline();

  // Mientras el detalle está abierto se sigue el estado del bug
  let lastPending = store.get().pendingIds;
  const unsubscribe = store.subscribe((state) => {
    const next = getBugById(state, bugId);
    if (!next) return modal.close();
    if (next !== bug || state.pendingIds !== lastPending) {
      bug = next;
      lastPending = state.pendingIds;
      renderBug();
    }
  });

  modal = openModal({
    title: bug.title,
    size: 'lg',
    onClose: unsubscribe,
    content: [
      h('div', { class: 'modal__body' },
        badges,
        dates,
        h('section', { class: 'detail-section' }, h('h3', { class: 'detail-section__title' }, 'Descripción'), description),
        gallery,
        h('section', { class: 'detail-section' },
          h('h3', { class: 'detail-section__title' }, 'Actividad'),
          timeline,
          commentForm),
      ),
      footer,
    ],
  });

  loadHistory(bugId)
    .then((entries) => { history = entries; renderTimeline(); })
    .catch((err) => renderTimeline(err.message));
}
