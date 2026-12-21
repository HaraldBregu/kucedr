export class AppState {
	private _isQuitting = false;

	get isQuitting(): boolean {
		return this._isQuitting;
	}

	setQuitting(quitting = true): void {
		this._isQuitting = quitting;
	}
}
