import React from 'react';
import { Trash2 } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function McpSecretInput({
	id,
	value,
	hint,
	clearLabel,
	onChange,
	onClear,
}: {
	readonly id: string;
	readonly value: string;
	readonly hint?: string;
	readonly clearLabel: string;
	readonly onChange: (value: string) => void;
	readonly onClear: () => void;
}): React.JSX.Element {
	return (
		<div className="flex w-full items-center gap-1 sm:w-52">
			<Input
				id={id}
				type="password"
				value={value}
				onChange={(e) => onChange(e.target.value)}
				placeholder={hint}
				autoComplete="off"
				className="h-8 w-full min-w-0 text-xs"
			/>
			{hint && (
				<Button
					type="button"
					variant="ghost"
					size="icon-sm"
					className="h-8 w-8 shrink-0"
					title={clearLabel}
					aria-label={clearLabel}
					onClick={onClear}
				>
					<Trash2 className="size-3.5" />
				</Button>
			)}
		</div>
	);
}
