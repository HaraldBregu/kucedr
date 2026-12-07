(() => {
	const credits = Number(new URLSearchParams(location.hash.slice(1)).get('credits')) || 0;
	addEventListener('load', () => {
		const drag = document.createElement('div');
		drag.style.cssText = 'position:fixed;inset:0 0 auto;height:32px;-webkit-app-region:drag;z-index:2147483647';
		document.body.append(drag);
		dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyC', key: 'c' }));
		setTimeout(() => dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyC', key: 'c' })), 100);
	});
	addEventListener('keydown', (event) => {
		if (event.key === 'Escape') location.href = `../../index.html#screen=select&credits=${credits}`;
	});
})();
