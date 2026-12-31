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
    if (!tools) return;
    if (!staff) return tools.remove();
    for (const btn of tools.querySelectorAll('[data-drawer-page]')) {
      if (!_canUseTabNow(btn.dataset.drawerPage)) btn.remove();
    }
    if (!tools.querySelector('button')) tools.remove();
  }
  window.refreshStaffNavigation = refresh;
  if (window.CU) refresh();
})();
