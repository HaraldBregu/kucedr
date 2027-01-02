import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { AppProvider } from './contexts';
import { LockGate } from './lock/Gate';
import { BrowserWindow } from './pages/home/browser/Window';
import './i18n';
import './index.css';
import './palette';
import { IS_MAC } from '@/lib/platform';
import { stepAnimations } from '@/lib/motion';

document.documentElement.classList.toggle('native-window-corners', IS_MAC);
stepAnimations();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Impossible to find the browser window root element');

createRoot(rootElement).render(
	<StrictMode>
		<AppProvider>
			<LockGate>
				<HashRouter>
					<BrowserWindow />
				</HashRouter>
			</LockGate>
		</AppProvider>
	</StrictMode>
);
