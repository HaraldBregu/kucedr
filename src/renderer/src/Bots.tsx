import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadCatalog } from './lib/providers';
import { Window } from './bots/Window';
import { AppProvider } from './contexts';
import { LockGate } from './lock/Gate';
import './i18n';
import './index.css';

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Impossible to find the bots window root element');

const root = createRoot(rootElement);

const render = (): void => {
	root.render(
		<StrictMode>
			<AppProvider>
				<LockGate>
					<Window />
				</LockGate>
			</AppProvider>
		</StrictMode>
	);
};

void loadCatalog()
	.catch(() => undefined)
	.finally(render);
