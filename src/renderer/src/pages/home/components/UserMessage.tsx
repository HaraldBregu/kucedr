import { useState, type FormEvent, type ReactElement } from 'react';
import {
	ArrowUp,
	ChevronDown,
	Copy,
	CornerDownRight,
	Pencil,
	X,
} from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { trimMessage } from '@shared/trim';
import { Button } from '@/components/ui/button';
import { Markdown } from '@/components/prompt-kit/markdown';
import { Message, MessageActions } from '@/components/prompt-kit/message';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { UserAttachment } from '../context/state';
import { Attachments } from './Attachments';
import { useFold } from './fold';
import { Hidden } from './Hidden';
import { userMarkdownComponents } from './markdown';
import { messageTime } from './time';

export function UserMessage({
	content,
	attachments = [],
	followUp = false,
	createdAtMs,
	canEdit = true,
	onEdit,
}: {
	readonly content: string;
	readonly attachments?: readonly UserAttachment[];
	readonly followUp?: boolean;
	readonly createdAtMs?: number;
	readonly canEdit?: boolean;
	readonly onEdit?: (content: string) => Promise<boolean>;
}): ReactElement | null {
	const [isEditing, setIsEditing] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	const [draft, setDraft] = useState(content);
	const [editError, setEditError] = useState<string | null>(null);
	const [open, setOpen] = useState(false);
	// A long message folds to its first lines inside its bubble, with a button that shows it whole; measured again once an edit closes.
	const [text, long] = useFold(!isEditing);
	const { t, i18n } = useTranslation();
	if (!content.trim() && attachments.length === 0) return null;
	const folded = long && !open;

	const copyMessage = (): void => {
		void (async () => {
			if (navigator.clipboard?.writeText) {
				const copied = await navigator.clipboard.writeText(content).then(
					() => true,
					() => false
				);
				if (copied) return;
			}

			const textarea = document.createElement('textarea');
			textarea.value = content;
			textarea.setAttribute('readonly', '');
			textarea.style.position = 'fixed';
			textarea.style.left = '-9999px';
			document.body.appendChild(textarea);
			textarea.select();
			document.execCommand('copy');
			document.body.removeChild(textarea);
		})();
	};

	const submitEdit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
		event.preventDefault();
		const nextContent = trimMessage(draft);
		if (!nextContent || isSaving || !onEdit) return;
		if (nextContent === content) {
			setIsEditing(false);
			return;
		}

		setIsSaving(true);
		setEditError(null);
		try {
			if (await onEdit(nextContent)) setIsEditing(false);
			else setEditError(t('chat.message.saveFailed', 'Could not save changes.'));
		} catch {
			setEditError(t('chat.message.saveFailed', 'Could not save changes.'));
		} finally {
			setIsSaving(false);
		}
	};

	return (
		<Message className="w-full justify-end">
			<div className="flex min-w-0 max-w-[78%] flex-col items-end gap-1">
				{followUp ? (
					<span
						data-slot="user-message-follow-up"
						className="flex items-center gap-1 text-xs text-muted-foreground"
					>
						<CornerDownRight className="size-3" />
						{t('chat.followUp.label')}
					</span>
				) : null}
				{attachments.length > 0 ? <Attachments attachments={attachments} /> : null}
				{isEditing ? (
					<form
						className="w-[min(36rem,75vw)] max-w-full rounded-xl border border-input bg-background p-2 shadow-sm"
						aria-label={t('chat.message.edit', 'Edit message')}
						onSubmit={(event) => void submitEdit(event)}
					>
						<Textarea
							autoFocus
							value={draft}
							aria-label={t('chat.message.editText', 'Edit message text')}
							className="max-h-60 min-h-24 resize-y border-0 bg-transparent shadow-none focus-visible:border-transparent focus-visible:ring-0 focus-visible:outline-none! dark:bg-transparent"
							disabled={isSaving}
							onChange={(event) => setDraft(event.target.value)}
						/>
						<div className="flex items-center justify-between gap-2 pt-2">
							{editError ? (
								<span className="text-xs text-destructive" role="alert">
									{editError}
								</span>
							) : (
								<span />
							)}
							<div className="flex items-center gap-1">
								<Button
									type="button"
									variant="ghost"
									size="icon-sm"
									aria-label={t('chat.message.cancelEdit', 'Cancel edit')}
									title={t('chat.message.cancelEdit', 'Cancel edit')}
									disabled={isSaving}
									onClick={() => {
										setDraft(content);
										setEditError(null);
										setIsEditing(false);
									}}
								>
									<X className="size-4" />
								</Button>
								<Button
									type="submit"
									size="icon-sm"
									className="rounded-full"
									aria-label={t('chat.message.submitEdit', 'Submit edit')}
									title={t('chat.message.submitEdit', 'Submit edit')}
									disabled={isSaving || !canEdit || !draft.trim()}
								>
									<ArrowUp className="size-4" />
								</Button>
							</div>
						</div>
					</form>
				) : content.trim() ? (
					<div
						data-slot="user-message-content"
						className="relative min-w-0 w-fit max-w-full overflow-hidden rounded-[18px] rounded-br-sm bg-primary"
					>
						<div className={cn(folded && 'max-h-40 overflow-hidden mask-b-from-40%')}>
							<div ref={text}>
								<Markdown
									className="min-w-0 max-w-full break-words px-[1em] py-[0.55em] text-(length:--chat-text-size) font-medium leading-[1.55] text-primary-foreground [overflow-wrap:anywhere] selection:bg-primary-foreground selection:text-primary"
									components={userMarkdownComponents}
								>
									{content}
								</Markdown>
							</div>
						</div>
					</div>
				) : null}
				{long && !isEditing ? (
					<Button type="button" variant="ghost" size="sm" className="text-muted-foreground" aria-expanded={open} onClick={() => setOpen(!open)}>
						{open ? t('chat.message.showLess', 'Show less') : t('chat.message.showMore', 'Show more')}
						<ChevronDown className={cn('transition-transform', open && 'rotate-180')} aria-hidden="true" />
					</Button>
				) : null}
				{!isEditing ? (
					<MessageActions className="gap-1">
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							className="text-muted-foreground hover:text-foreground"
							aria-label={t('chat.message.copy', 'Copy message')}
							title={t('chat.message.copy', 'Copy message')}
							disabled={!content.trim()}
							onClick={copyMessage}
						>
							<Copy className="size-3.5" />
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="icon-xs"
							className="text-muted-foreground hover:text-foreground"
							aria-label={t('chat.message.edit', 'Edit message')}
							title={t('chat.message.edit', 'Edit message')}
							disabled={!canEdit || !onEdit || !content.trim()}
							onClick={() => {
								setDraft(content);
								setEditError(null);
								setIsEditing(true);
							}}
						>
							<Pencil className="size-3.5" />
						</Button>
						<Hidden text={content} />
						{createdAtMs !== undefined && (
							<span className="text-[11px] whitespace-nowrap tabular-nums">{messageTime(createdAtMs, i18n.language)}</span>
						)}
					</MessageActions>
				) : null}
			</div>
		</Message>
	);
}
