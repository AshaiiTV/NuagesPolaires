// Staff editors use custom overlays. Native dialogs and the avatar cropper
// manage their own focus and can temporarily sit above one of these editors.
window.NPModal = (function () {
  'use strict';
  const editors = new Set(['m-event','m-editb','m-addb','m-edits','m-addp',
    'm-addi','m-remi','m-serm','m-branch','m-palier','m-lieu']);
  let editor, opener, returning;
  const editing = () => editor && editor.root.isConnected && editor.root.classList.contains('open') && !window.__logoutBusy;
  const active = () => editing() && !document.querySelector('dialog[open], #m-avatar-crop.open, #np-oath-tree');
  const fields = root => Array.from(root.querySelectorAll('input, textarea, select'));
  const read = field => field.type === 'checkbox' || field.type === 'radio' ? field.checked : field.value;
  const changed = () => editor.values.some(([field,value]) => read(field) !== value) ||
    editor.branch !== editor.root.querySelector('.bropt.sel');
  const focusable = root => Array.from(root.querySelectorAll('button, a[href], input, select, textarea, [tabindex]'))
    .filter(el => el.tabIndex >= 0 && !el.disabled && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');

  function opened(root) {
    if (!editors.has(root.id)) return;
    const panel = root.querySelector('.modal');
    const title = panel.querySelector('.mtit');
    if (!title) return;
    const trigger = opener || document.activeElement;
    editor = {root, title, trigger, url:location.href, state:history.state, branch:root.querySelector('.bropt.sel'),
      values:fields(root).map(field => [field,read(field)])};
    title.id ||= root.id + '-heading';
    title.tabIndex = -1;
    panel.setAttribute('role','dialog');
    panel.setAttribute('aria-modal','true');
    panel.setAttribute('aria-labelledby',title.id);
    panel.querySelector('.mclose')?.setAttribute('aria-label','Fermer la fenêtre');
    panel.scrollTop = 0;
    title.focus({preventScroll:true});
  }
  function closed(root) {
    if (editor?.root !== root) return;
    const {trigger} = editor;
    editor = null;
    if (window.__logoutBusy || !trigger) return;
    // Saving can replace the event list or the whole bestiary in the same turn.
    const action = trigger.getAttribute('onclick');
    requestAnimationFrame(() => {
      if (editor || document.querySelector('dialog[open], .moverlay.open') || window.__logoutBusy) return;
      const target = trigger.isConnected ? trigger :
        action && Array.from(document.querySelectorAll('.tab-content.active button[onclick]'))
          .find(button => button.getAttribute('onclick') === action);
      if (target && target.getClientRects().length) target.focus({preventScroll:true});
    });
  }
  function canDiscard() {
    if (editor.root.querySelector('[aria-busy="true"]')) return false;
    if (!changed()) return true;
    if (!window.confirm('Abandonner les modifications non enregistrées et fermer cette fenêtre ?')) {
      resume();
      return false;
    }
    for (const [field,value] of editor.values) {
      if (typeof value === 'boolean') field.checked = value;
      else if (field.type !== 'file') field.value = value;
    }
    if (editor.root.id === 'm-addp') previewMJProfile();
    return true;
  }
  function resume() {
    const saved = editor;
    requestAnimationFrame(() => {
      if (saved && editor === saved && active()) (saved.lastField || saved.title).focus({preventScroll:true});
    });
  }
  function navigation(event) {
    if (returning) {
      const expected = returning;
      returning = null;
      if (location.href === expected) { resume(); return true; }
    }
    if (!editing() || document.querySelector('dialog[open]')) return false;
    // Back inside the cropper dismisses only that layer.
    if (document.querySelector('#m-avatar-crop.open')) closeModal('m-avatar-crop');
    else if (canDiscard()) {
      closeModal(editor.root.id);
      return false;
    }
    // A popstate fires after traversal. Undo only this move, preserving Forward.
    const delta = (editor.state?.npDepth || 0) - (event.state?.npDepth || 0);
    if (delta) {
      returning = editor.url;
      history.go(delta);
    } else {
      history.replaceState(editor.state,'',editor.url);
    }
    return true;
  }
  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!active()) {
      // Touch activation in WebKit does not always focus the tapped button.
      opener = button;
      setTimeout(() => { if (opener === button) opener = null; },0);
      return;
    }
    if (button && editor.root.contains(button) && button.getAttribute('onclick') === 'openNewPlayerAvatarCrop()') {
      button.focus({preventScroll:true});
      editor.lastField = button;
    }
    const backdrop = event.target === editor.root && editor.root.id !== 'm-edits';
    const cancel = button && editor.root.contains(button) &&
      (button.classList.contains('mclose') || button.getAttribute('onclick')?.startsWith('closeModal('));
    if (!backdrop && !cancel) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (canDiscard()) closeModal(editor.root.id);
  },true);
  document.addEventListener('keydown', event => {
    if (!active()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.isComposing && canDiscard()) closeModal(editor.root.id);
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = focusable(editor.root);
    const first = buttons[0], last = buttons[buttons.length-1];
    if (!first || !editor.root.contains(event.target) || (event.shiftKey ?
      event.target === first || event.target === editor.title : event.target === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first)?.focus();
    }
  },true);
  document.addEventListener('focusin', event => {
    if (!active()) return;
    if (!editor.root.contains(event.target)) editor.title.focus({preventScroll:true});
    else if (event.target.matches('input, textarea, select')) editor.lastField = event.target;
  },true);
  window.addEventListener('beforeunload', event => {
    if (!editing() || !changed()) return;
    event.preventDefault();
    event.returnValue = true;
  });
  return {opened,closed,navigation};
})();
