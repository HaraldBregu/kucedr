const BEFORE = String.raw`(?:(?<![\p{LC}\p{N}](?=[\p{LC}\p{N}]))|(?<=\\(?:[bfnrt]|u[\da-fA-F]{4})|%[\da-fA-F]{2}))`;
const AFTER = String.raw`(?!(?<=[\p{LC}\p{N}])[\p{LC}\p{N}])`;

export function whole(pattern: string): string {
	return `${BEFORE}(?:${pattern})${AFTER}`;
}
