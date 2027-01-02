import type { JSONContent } from '@tiptap/core';

const ESCAPED_ADDRESS = /((?:(?:https?|ftp):\/\/|www\.)[a-z\d-](?=[^\s<]*[\\`*_[\]~&>])[^\s<]*)/i;

// An escape in a bare address becomes part of the address, so one that needs escapes is written as a link.
export function linkAddresses(node: JSONContent): JSONContent {
	if (node.type === 'codeBlock' || !node.content) return node;
	return {
		...node,
		content: node.content.flatMap((child) => {
			if (child.type !== 'text' || child.marks?.some(({ type }) => type === 'code' || type === 'link')) return linkAddresses(child);
			return (child.text ?? '').split(ESCAPED_ADDRESS).flatMap((text, index) => {
				if (index % 2 === 0) return text ? { ...child, text } : [];
				let address = text;
				while (/[?!.,:;*_'"~\]>]$/.test(address) || (address.endsWith(')') && address.split(')').length > address.split('(').length)) address = address.slice(0, -1);
				const href = (/^www/i.test(address) ? `http://${address}` : address).replace(/\\/g, '%5C');
				return [
					{ ...child, text: address, marks: [{ type: 'link', attrs: { href } }, ...(child.marks ?? [])] },
					...(address === text ? [] : [{ ...child, text: text.slice(address.length) }]),
				];
			});
		}),
	};
}
