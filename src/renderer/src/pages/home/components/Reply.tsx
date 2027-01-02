import { useTranslation } from 'react-i18next';
import { Reply, X } from '@kucedr/icons';
import { Button } from '@/components/ui/button';

export function ReplyPreview({
	name = 'Kucedr',
	content,
	onCancel,
}: {
	readonly name?: string;
	readonly content: string;
	readonly onCancel: () => void;
}) {
	const { t } = useTranslation();
	return (
		<div
			role="group"
			aria-label={t('chat.reply.title', { name, defaultValue: 'Replying to {{name}}' })}
			className="flex min-w-0 items-start gap-2 rounded-md border-l-2 border-primary bg-muted/50 px-3 py-2"
		>
			<Reply className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
			<div className="min-w-0 flex-1">
				<p className="text-xs font-medium">{t('chat.reply.title', { name, defaultValue: 'Replying to {{name}}' })}</p>
				<p className="line-clamp-2 whitespace-pre-wrap text-xs text-muted-foreground [overflow-wrap:anywhere]">
					{content}
				</p>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				aria-label={t('chat.reply.cancel', 'Cancel reply')}
				onClick={(event) => {
					event.stopPropagation();
					onCancel();
				}}
			>
				<X className="size-3.5" />
			</Button>
		</div>
	);
}
