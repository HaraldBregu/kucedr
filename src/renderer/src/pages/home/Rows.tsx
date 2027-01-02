import { useState, type ReactElement } from 'react';
import { Near } from '@/components/near';

const BATCH = 60;

// A list of chats. A long one draws its first rows, and more as their end comes near the view.
export function Rows<Item>({
	items,
	row,
}: {
	readonly items: Item[];
	readonly row: (item: Item, index: number, items: Item[]) => ReactElement;
}): ReactElement {
	const [drawn, setDrawn] = useState(BATCH);
	return (
		<>
			<ul className="flex min-w-0 flex-col gap-1">
				{items.slice(0, drawn).map((item, index) => row(item, index, items))}
			</ul>
			{drawn < items.length && <Near key={drawn} onNear={() => setDrawn(drawn + BATCH)} />}
		</>
	);
}
