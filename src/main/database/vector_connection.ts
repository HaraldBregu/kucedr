import type { DatabaseConfiguration } from '../../shared/database_types';
import { findVectorDatabaseAdapter, supportsVectorDatabase } from './vector_adapters';
import type { VectorDatabaseAdapter } from './vector_types';
import { phrase } from '../phrase';

export interface VectorDatabaseConnection {
	readonly configuration: DatabaseConfiguration;
	readonly adapter: VectorDatabaseAdapter;
	readonly apiKey: string;
}

export function selectedVectorDatabaseConnection(
	configuration: DatabaseConfiguration
): VectorDatabaseConnection {
	if (!configuration.providerId || !configuration.databaseId) {
		throw new Error(phrase('vectorSelect'));
	}
	if (!supportsVectorDatabase(configuration.providerId, configuration.databaseId)) {
		throw new Error(phrase('vectorUnsupported'));
	}
	const adapter = findVectorDatabaseAdapter(configuration.providerId, configuration.databaseId);
	if (!adapter) throw new Error(phrase('vectorUnsupported'));
	const apiKey = adapter.apiKey()?.trim();
	if (!apiKey) {
		throw new Error(
			phrase('vectorKey', { databaseName: adapter.service.databaseName })
		);
	}
	return { configuration, adapter, apiKey };
}

export function isCurrentVectorDatabaseConnection(
	connection: VectorDatabaseConnection,
	configuration: DatabaseConfiguration
): boolean {
	try {
		const current = selectedVectorDatabaseConnection(configuration);
		return (
			current.configuration.providerId === connection.configuration.providerId &&
			current.configuration.databaseId === connection.configuration.databaseId &&
			current.apiKey === connection.apiKey
		);
	} catch {
		return false;
	}
}
