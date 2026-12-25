import '@testing-library/jest-dom';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

// No texts are loaded: a label is its default value with the values filled in, or its key.
void i18next.use(initReactI18next).init({ lng: 'en', resources: {}, initAsync: false, interpolation: { escapeValue: false } });

Object.defineProperty(globalThis, '__APP_LINKS__', {
	configurable: true,
	value: { help: '', terms: '', privacy: '', license: '', security: '', notices: '' },
});
