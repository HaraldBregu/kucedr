import { ClipboardItem } from 'electron';

const MARKERS: Record<string, string[]> = {
	darwin: ['org.nspasteboard.ConcealedType'],
	win32: [
		'ExcludeClipboardContentFromMonitorProcessing',
		'CanIncludeInClipboardHistory',
		'CanUploadToCloudClipboard',
	],
};

export function concealed(text: string): ClipboardItem {
	const zero = new Blob([new Uint8Array(4)]);
	return new ClipboardItem({
		'text/plain': text,
		...Object.fromEntries(
			(MARKERS[process.platform] ?? []).map((format) => [
				`electron application/osclipboard;format="${format}"`,
				zero,
			])
		),
	});
}
