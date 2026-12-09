export function strike(failures: number | undefined, failed: boolean): number {
	return failed ? (failures ?? 0) + 1 : 0;
}
