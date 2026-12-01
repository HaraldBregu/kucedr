// Kucedr sends no telemetry, so the driver's usage events and update checks are switched off.
export const DRIVER_ENV: Readonly<Record<string, string>> = {
	CUA_DRIVER_RS_TELEMETRY_ENABLED: 'false',
	CUA_TELEMETRY_ENABLED: 'false',
	CUA_DRIVER_RS_UPDATE_CHECK: 'false',
	DO_NOT_TRACK: '1',
};
