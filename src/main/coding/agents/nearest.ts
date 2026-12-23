// The reasoning efforts agents name, from least to most.
export const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];

// The requested effort when the model has it, otherwise the nearest one it has.
export const nearest = (wanted: string, supported: readonly string[]): string | undefined =>
	supported.includes(wanted)
		? wanted
		: [...supported].sort(
				(a, b) => Math.abs(EFFORTS.indexOf(a) - EFFORTS.indexOf(wanted)) - Math.abs(EFFORTS.indexOf(b) - EFFORTS.indexOf(wanted))
			)[0];
