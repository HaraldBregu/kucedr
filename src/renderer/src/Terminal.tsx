import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { Forward } from './bots/Forward';
import { AppProvider } from './contexts';
import { LockGate } from './lock/Gate';
import { TerminalWindow } from './pages/home/terminal/Window';
import './i18n';
import './index.css';
import './palette';
import { stepAnimations } from '@/lib/motion';
import { IS_MAC } from '@/lib/platform';

document.documentElement.classList.toggle('native-window-corners', IS_MAC);
stepAnimations();

const rootElement = document.getElementById('root');
if (!rootElement) throw new Error('Impossible to find the terminal window root element');

createRoot(rootElement).render(
	<StrictMode>
		<AppProvider>
			<LockGate>
				<MemoryRouter>
					<Forward />
					<TerminalWindow />
				</MemoryRouter>
			</LockGate>
		</AppProvider>
	</StrictMode>
);
