/** A tool result that shows the model images, such as screenshots, beside its text. */
export class ImageOutput {
	constructor(
		readonly text: string,
		readonly images: readonly { readonly base64: string; readonly mimeType: string }[]
	) {}
}
