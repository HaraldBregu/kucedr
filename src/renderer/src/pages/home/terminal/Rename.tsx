import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

// A terminal's or session's name being changed in place: Enter or leaving the field saves, Escape does not. title: the name the
// user gave before, kept when nothing changed; onRenamed gets the new one, empty for none, and onDone follows a key that ends it.
export function Rename({
	name,
	title,
	className,
	onRenamed,
	onDone,
}: {
	readonly name: string;
	readonly title?: string;
	readonly className?: string;
	readonly onRenamed: (name: string) => void;
	readonly onDone: () => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<Input
			autoFocus
			maxLength={64}
			defaultValue={name}
			aria-label={t('common.rename', 'Rename')}
			className={cn(
				'h-7 min-w-0 flex-1 border-0 bg-transparent text-sm shadow-none outline-none focus-visible:outline-none! ring-0 focus-visible:border-0 focus-visible:ring-0 dark:bg-transparent',
				className
			)}
			onFocus={(event) => event.currentTarget.select()}
			onKeyDown={(event) => {
				if (event.key === 'Escape') event.currentTarget.value = name;
				else if (event.key !== 'Enter') return;
				event.currentTarget.blur();
				onDone();
			}}
			onBlur={(event) => {
				const next = event.currentTarget.value.trim();
				onRenamed(next === name ? (title ?? '') : next);
			}}
		/>
	);
}
