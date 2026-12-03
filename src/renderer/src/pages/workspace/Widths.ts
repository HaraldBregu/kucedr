import { Extension } from '@tiptap/core';

// ponytail: widths are stored per file by table/column index, so inserting a table above another shifts them; store them in the markdown if that matters
export const WorkspaceTableWidths = Extension.create<{ key: string }>({
	name: 'workspaceTableWidths',
	addOptions() {
		return { key: '' };
	},
	onCreate() {
		let saved: (number | null)[][] = [];
		try {
			saved = JSON.parse(localStorage.getItem(this.options.key) ?? '[]') as (number | null)[][];
		} catch {
			return;
		}
		const { tr } = this.editor.state;
		let table = -1;
		tr.doc.descendants((node, pos) => {
			if (node.type.name === 'table') table++;
			if (node.type.name !== 'tableRow') return true;
			node.forEach((cell, offset, index) => {
				const width = saved[table]?.[index];
				if (width) tr.setNodeAttribute(pos + 1 + offset, 'colwidth', [width]);
			});
			return false;
		});
		if (tr.docChanged) this.editor.view.dispatch(tr.setMeta('preventUpdate', true).setMeta('addToHistory', false));
	},
	onUpdate() {
		const widths: (number | null)[][] = [];
		this.editor.state.doc.descendants((node) => {
			if (node.type.name !== 'table') return true;
			const row = node.firstChild;
			widths.push(row ? Array.from({ length: row.childCount }, (_, index) => (row.child(index).attrs.colwidth as number[] | null)?.[0] ?? null) : []);
			return false;
		});
		if (widths.some((table) => table.some(Boolean))) localStorage.setItem(this.options.key, JSON.stringify(widths));
		else localStorage.removeItem(this.options.key);
	},
});
