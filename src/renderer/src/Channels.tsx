import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { loadCatalog } from './lib/providers';
import { Forward } from './bots/Forward';
import { AppProvider } from './contexts';
import { LockGate } from './lock/Gate';
import { ChannelsWindow } from './pages/channels/Window';
import './i18n';
import './index.css';
import './palette';
import { IS_MAC } from '@/lib/platform';
import { stepAnimations } from '@/lib/motion';

document.documentElement.classList.toggle('native-window-corners', IS_MAC);
stepAnimations();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Impossible to find the channels window root element');

const root = createRoot(rootElement);

const render = (): void => {
	root.render(
		<StrictMode>
			<AppProvider>
				<LockGate>
					<MemoryRouter>
						<Forward />
						<ChannelsWindow />
					</MemoryRouter>
				</LockGate>
			</AppProvider>
		</StrictMode>
	);
};

void loadCatalog()
	.catch(() => undefined)
	.finally(render);
window.app.onModelsChanged(() => void loadCatalog().then(render).catch(() => undefined));
