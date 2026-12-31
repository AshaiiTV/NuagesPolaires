/* Nuages Polaires — a quiet descent through the public landscape. */
(function () {
  'use strict';

  var home = document.getElementById('s-home');
  var hero = home && home.querySelector('.np-hero');
  var depths = home && home.querySelector('.np-world-depths');
  if (!home || !hero || !depths) return;

  // Le décor couvre tout le bas de la page. Sa boîte commence au niveau des
  // raccourcis, bien avant le texte illustré, d’où une sonde sur les chapitres.
  var scenery = depths.querySelector('.np-world-scenery img[data-src]');
  if (scenery) {
    if ('IntersectionObserver' in window) {
      var nearby = new IntersectionObserver(function (entries) {
        if (!entries.some(function (entry) { return entry.isIntersecting; })) return;
        nearby.disconnect();
        scenery.src = scenery.dataset.src;
      }, { rootMargin: '100px 0px' });
      depths.querySelectorAll('.np-section').forEach(function (section) { nearby.observe(section); });
    } else {
      scenery.src = scenery.dataset.src;
    }
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var narrowViewport = window.matchMedia('(max-width: 760px)');
  var rail = Array.from(home.querySelectorAll('.np-public-nav [data-public-section]'));
  var activeLink = rail[0];
  home.addEventListener('click', function (event) {
    var link = event.target.closest('[data-public-section]');
    if (!link) return;
    var section = document.getElementById(link.dataset.publicSection);
    if (!section || !home.contains(section)) return;
    section.focus({ preventScroll: true });
    var behavior = reducedMotion.matches ? 'instant' : 'smooth';
    // Sur mobile le logo et la connexion précèdent le contenu principal.
    if (section.id === 'np-home-content') window.scrollTo({ top: 0, behavior: behavior });
    else section.scrollIntoView({ behavior: behavior });
  });
  var pendingFrame = 0;
  var previous = Object.create(null);
  // Several legacy UI observers watch every style attribute under body.
  // Updating a scoped CSS rule keeps scrolling from waking those observers.
  var motionStyle = document.createElement('style');
  motionStyle.id = 'np-home-depth-motion';
  motionStyle.textContent = 'html[data-np-design="polar"] #s-home {}';
  document.head.appendChild(motionStyle);
  var motionProperties = motionStyle.sheet.cssRules[0].style;

  function visible() {
    return !document.hidden && home.isConnected && !home.hidden && home.classList.contains('active');
  }

  function clamp(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function setShift(name, value) {
    var next = (Math.round(value * 10) / 10) + 'px';
    if (previous[name] === next) return;
    previous[name] = next;
    motionProperties.setProperty(name, next);
  }

  function render() {
    pendingFrame = 0;
    if (!visible()) return;

    var skyShift = 0;
    var depthShift = 0;
    var mistShift = 0;
    var viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    var current = rail[0];
    rail.forEach(function (link) {
      var section = document.getElementById(link.dataset.publicSection);
      if (section && section.getBoundingClientRect().top <= viewportHeight * .35) current = link;
    });
    if (current !== activeLink) {
      if (activeLink) activeLink.removeAttribute('aria-current');
      current.setAttribute('aria-current', 'location');
      activeLink = current;
    }
    if (!reducedMotion.matches) {
      // Read geometry together, before updating the three inherited transforms.
      var heroRect = hero.getBoundingClientRect();
      var depthRect = depths.getBoundingClientRect();
      var mobile = narrowViewport.matches;
      var skyProgress = clamp(-heroRect.top / Math.max(1, heroRect.height), 0, 1);
      var depthProgress = clamp(
        (viewportHeight - 2 * depthRect.top - depthRect.height) / Math.max(1, viewportHeight + depthRect.height),
        -1, 1
      );
      skyShift = skyProgress * (mobile ? 45 : 90);
      depthShift = depthProgress * (mobile ? 45 : 90);
      mistShift = depthProgress * (mobile ? -28 : -55);
    }

    setShift('--np-sky-shift', skyShift);
    setShift('--np-depth-shift', depthShift);
    setShift('--np-mist-shift', mistShift);
  }

  function schedule() {
    if (!visible()) {
      if (pendingFrame) window.cancelAnimationFrame(pendingFrame);
      pendingFrame = 0;
      return;
    }
    if (!pendingFrame) pendingFrame = window.requestAnimationFrame(render);
  }

  window.addEventListener('scroll', schedule, { passive: true });
  window.addEventListener('resize', schedule, { passive: true });
  window.addEventListener('pageshow', schedule);
  document.addEventListener('visibilitychange', schedule);

  // A return from another SPA screen needs fresh geometry after display:none.
  new MutationObserver(schedule).observe(home, { attributes: true, attributeFilter: ['class', 'hidden'] });
  if (typeof ResizeObserver === 'function') {
    var resizeObserver = new ResizeObserver(schedule);
    resizeObserver.observe(home);
    resizeObserver.observe(hero);
    resizeObserver.observe(depths);
  }

  if (typeof reducedMotion.addEventListener === 'function') {
    reducedMotion.addEventListener('change', schedule);
  } else {
    reducedMotion.addListener(schedule);
  }

  schedule();
})();
