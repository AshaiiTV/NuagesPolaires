/* Accès à l'équipe. On filtre le modèle à la connexion, puis on contrôle
   encore la destination à chaque ouverture et lors du changement de page. */
(() => {
  'use strict';
  function refresh() {
    const role = window.CU ? roleKey(CU) : '';
    for (const key of ['admin','mj','designer']) {
      document.body.classList.toggle('np-is-' + key, role === key);
    }
    const staff = ['admin','mj','designer'].includes(role);
    document.body.classList.toggle('np-is-staff', staff);
    const tools = document.getElementById('drawer-staff-section');
    const trigger = document.getElementById('team-btn');
    trigger.hidden = true;
    if (!tools) return;
    if (!staff) return tools.remove();
    for (const btn of tools.querySelectorAll('[data-drawer-page]')) {
      if (!_canUseTabNow(btn.dataset.drawerPage)) btn.remove();
    }
    for (const section of tools.querySelectorAll('section')) {
      if (!section.querySelector('button')) section.remove();
    }
    if (!tools.querySelector('button')) tools.remove();
    else {
      trigger.hidden = false;
      if (role === 'mj') tools.querySelector('[data-drawer-page="panel-mj"] small').textContent = 'Scènes et dossiers des personnages';
    }
  }
  window.refreshStaffNavigation = refresh;
  if (window.CU) refresh();
})();
