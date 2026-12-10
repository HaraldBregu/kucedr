import type { PersonaModel } from '../../shared/personas';
import { currentPersona } from './current';
import { modelInstalled } from './installed';
import { wanted } from './wanted';

export function personaModel(): PersonaModel | undefined {
	const persona = currentPersona();
	return persona && wanted(persona.manifest, 'models')?.find(modelInstalled);
}
