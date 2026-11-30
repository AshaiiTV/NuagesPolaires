// Le paysage suit le défilement naturel. Les trois plans restent immobiles
// lorsque la personne préfère réduire les animations.
export function suivrePaysage(accueil: HTMLElement, hero: HTMLElement, profondeurs: HTMLElement) {
	const mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)');
	const telephone = window.matchMedia('(max-width: 760px)');
	let frame = 0;
	function dessiner() {
		frame = 0;
		if (document.hidden || mouvementReduit.matches) return;
		const ciel = hero.getBoundingClientRect();
		const fond = profondeurs.getBoundingClientRect();
		const hauteur = window.innerHeight;
		const amplitude = telephone.matches ? 45 : 90;
		const progresCiel = Math.min(1, Math.max(0, -ciel.top / Math.max(1, ciel.height)));
		const progresFond = Math.min(
			1,
			Math.max(-1, (hauteur - 2 * fond.top - fond.height) / Math.max(1, hauteur + fond.height))
		);
		accueil.style.setProperty('--np-sky-shift', (progresCiel * amplitude).toFixed(1) + 'px');
		accueil.style.setProperty('--np-depth-shift', (progresFond * amplitude).toFixed(1) + 'px');
		accueil.style.setProperty(
			'--np-mist-shift',
			(progresFond * (telephone.matches ? -28 : -55)).toFixed(1) + 'px'
		);
	}
	function actualiser() {
		if (!frame && !mouvementReduit.matches && !document.hidden)
			frame = requestAnimationFrame(dessiner);
	}
	const taille = new ResizeObserver(actualiser);
	taille.observe(hero);
	taille.observe(profondeurs);
	window.addEventListener('scroll', actualiser, { passive: true });
	window.addEventListener('resize', actualiser);
	document.addEventListener('visibilitychange', actualiser);
	mouvementReduit.addEventListener('change', actualiser);
	actualiser();
	return () => {
		cancelAnimationFrame(frame);
		taille.disconnect();
		window.removeEventListener('scroll', actualiser);
		window.removeEventListener('resize', actualiser);
		document.removeEventListener('visibilitychange', actualiser);
		mouvementReduit.removeEventListener('change', actualiser);
	};
}
