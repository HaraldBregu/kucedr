import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { loadModels } from './lib/providers';
import { holdAttachments } from './pages/home/attachments/hold';
import './i18n';
import './index.css';
import { IS_MAC } from '@/lib/platform';
import { stepAnimations } from '@/lib/motion';

document.documentElement.classList.toggle('native-window-corners', IS_MAC);
stepAnimations();

const rootElement = document.getElementById('root');

if (!rootElement) {
	throw new Error('Impossible to find the root element');
}

const root = createRoot(rootElement);

const render = (): void => {
	root.render(
		<StrictMode>
			<App />
		</StrictMode>,
	);
};

render();
holdAttachments();
void loadModels().then(render).catch(() => undefined);
window.app.onModelsChanged(() => void loadModels().then(render).catch(() => undefined));
