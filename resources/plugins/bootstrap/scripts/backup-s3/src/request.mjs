const messages = {
	AccessDenied: 'The storage credentials do not have permission to access this bucket.',
	InvalidAccessKeyId: 'The storage access key ID is invalid.',
	SignatureDoesNotMatch: 'The storage credentials or region are incorrect.',
	NoSuchBucket: 'The configured storage bucket was not found.',
	NoSuchKey: 'The backup file was not found in storage.',
	InvalidRegion: 'The configured storage region is invalid.',
};

export function requestError(error) {
	const name = error instanceof Error ? error.name : '';
	throw Object.assign(
		new Error(messages[name] ?? 'The S3 request failed. Check the storage provider connection.', { cause: error }),
		{ fatal: name === 'TimeoutError' && !error.code }
	);
}
