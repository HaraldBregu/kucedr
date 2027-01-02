import type {
	CloudChange,
	CloudChatMessage,
	CloudChatMessageInput,
	CloudChatSession,
	CloudChatSessionInput,
	CloudFile,
	CloudFileUpload,
} from '../../shared/cloud_types';
import type { AccountSession } from './account';
import type { CloudRepository } from './repository';
import { phrase } from '../phrase';

interface CloudAuthPort {
	getAccessToken(): string | null;
	getSignedInUserId(): string | undefined;
	onSessionChanged(listener: (session: AccountSession | null) => void): () => void;
}

export class CloudService {
	private readonly listeners = new Set<(change: CloudChange) => void>();
	private unsubscribeSession?: () => void;
	private repositorySessionUpdate = Promise.resolve();

	constructor(
		private readonly auth: CloudAuthPort,
		private readonly repository?: CloudRepository
	) {}

	initialize(): void {
		if (this.unsubscribeSession) return;
		this.unsubscribeSession = this.auth.onSessionChanged((session) => {
			this.updateRepositorySession(session?.accessToken ?? null);
		});
		const token = this.auth.getAccessToken();
		if (token) this.updateRepositorySession(token);
	}

	onSessionChanged(listener: (change: CloudChange) => void): () => void {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}

	listSessions(): Promise<CloudChatSession[]> {
		this.requireUserId();
		return this.remote().listSessions();
	}

	upsertSession(input: CloudChatSessionInput): Promise<CloudChatSession> {
		return this.remote().upsertSession(this.requireUserId(), input);
	}

	async deleteSession(sessionId: string): Promise<void> {
		this.requireUserId();
		await this.remote().deleteSession(sessionId);
		await this.remote().unwatchSession(sessionId);
	}

	listMessages(sessionId: string): Promise<CloudChatMessage[]> {
		this.requireUserId();
		return this.remote().listMessages(sessionId);
	}

	upsertMessage(input: CloudChatMessageInput): Promise<CloudChatMessage> {
		return this.remote().upsertMessage(this.requireUserId(), input);
	}

	uploadFile(input: CloudFileUpload): Promise<CloudFile> {
		return this.remote().uploadFile(this.requireUserId(), input);
	}

	downloadFile(fileId: string): Promise<ArrayBuffer> {
		this.requireUserId();
		return this.remote().downloadFile(fileId);
	}

	async deleteFile(fileId: string): Promise<void> {
		this.requireUserId();
		await this.remote().deleteFile(fileId);
	}

	async watchSession(sessionId: string): Promise<void> {
		this.requireUserId();
		await this.remote().watchSession(sessionId, (event) => {
			this.listeners.forEach((listener) => listener({ sessionId, event }));
		});
	}

	async unwatchSession(sessionId: string): Promise<void> {
		await this.remote().unwatchSession(sessionId);
	}

	async destroy(): Promise<void> {
		this.unsubscribeSession?.();
		this.unsubscribeSession = undefined;
		await this.repositorySessionUpdate;
		await this.repository?.clearWatches();
		this.listeners.clear();
	}

	private updateRepositorySession(accessToken: string | null): void {
		const repository = this.repository;
		if (!repository) return;
		this.repositorySessionUpdate = this.repositorySessionUpdate.then(async () => {
			await repository.setAccessToken(accessToken).catch(() => undefined);
			if (!accessToken) await repository.clearWatches().catch(() => undefined);
		});
	}

	private remote(): CloudRepository {
		if (!this.repository) throw new Error(phrase('cloudNoSync'));
		return this.repository;
	}

	private requireUserId(): string {
		const userId = this.auth.getSignedInUserId();
		if (!userId) throw new Error(phrase('cloudSignIn'));
		return userId;
	}
}
