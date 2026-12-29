import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowUp, Square } from '@kucedr/icons';
import { AnimatePresence, motion } from 'motion/react';
import { InputGroupButton } from '@/components/ui/input-group';
import { PromptInputAction } from '@/components/ui/prompt-input';

export function PromptSubmit({
	isLoading,
	onAction,
	disabled,
}: {
	readonly isLoading: boolean;
	readonly onAction: () => void;
	readonly disabled?: boolean;
}): ReactElement {
	const { t } = useTranslation();
	const label = isLoading ? t('composer.stop', 'Stop generation') : t('composer.send', 'Send message');
	const iconKey = isLoading ? 'stop' : 'send';
	const icon = isLoading ? (
		<Square className="size-4 fill-current" />
	) : (
		<ArrowUp className="size-4" />
	);

	return (
		<PromptInputAction tooltip={label}>
			<InputGroupButton
				type="button"
				variant="default"
				size="icon-sm"
				className="overflow-hidden rounded-full"
				aria-label={label}
				disabled={disabled}
				onClick={onAction}
			>
				<AnimatePresence mode="wait" initial={false}>
					<motion.span
						key={iconKey}
						initial={{ opacity: 0, y: 8 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: -8 }}
						transition={{ duration: 0.14, ease: [0.4, 0, 0.2, 1] }}
						className="flex items-center justify-center"
					>
						{icon}
					</motion.span>
				</AnimatePresence>
			</InputGroupButton>
		</PromptInputAction>
	);
}
