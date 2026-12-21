import type { CatalogService } from '../../shared/provider_types';

export function mcpHeaders(
	service: CatalogService | undefined,
	settings: Readonly<Record<string, string>> = {}
): Record<string, string> | undefined {
	if (!service?.headers) return undefined;
	const properties = service.settings?.inputSchema.properties ?? {};
	let complete = true;
	const headers = Object.fromEntries(
		Object.entries(service.headers).map(([header, template]) => [
			header,
			template.replace(/\{(\w+)\}/g, (_, name: string) => {
				const setting = settings[name] || String(properties[name]?.default ?? '');
				if (!setting) complete = false;
				return setting;
			}),
		])
	);
	return complete ? headers : undefined;
}
