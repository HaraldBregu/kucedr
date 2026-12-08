const list = document.getElementById('games');
const player = document.getElementById('player');
const frame = document.getElementById('frame');
const title = document.getElementById('title');
const back = document.getElementById('back');

for (const game of GAMES) {
	const item = document.createElement('button');
	item.innerHTML = `<img src="${game.image}" alt="" /><span>${game.title}</span>`;
	item.addEventListener('click', () => {
		frame.src = game.url;
		title.textContent = game.title;
		list.hidden = true;
		player.hidden = false;
		back.hidden = false;
	});
	list.append(item);
}

back.addEventListener('click', () => {
	frame.src = 'about:blank';
	title.textContent = 'Retro';
	player.hidden = true;
	list.hidden = false;
	back.hidden = true;
});
