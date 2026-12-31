import { useRef, useState, type KeyboardEvent, type ReactElement } from 'react';
import type { Editor } from '@tiptap/react';
import { escapeMarkdown } from '@/lib/escape';
import {
	PromptInput,
	usePromptInput,
	type PromptInputProps,
} from '@/components/ui/prompt-input';
import { PromptFolders } from './prompt-folders';
import { PromptSlash } from './prompt-slash';
import { TextEditor } from './text-editor';

export type PromptEditorProps = Omit<PromptInputProps, 'children'> & {
	readonly placeholder?: string;
	readonly ariaLabel?: string;
	readonly skillIds?: readonly string[];
	readonly skills?: readonly string[];
	// The coding agent that answers in this chat; the slash menu then lists its commands.
	readonly harness?: { readonly id: string; readonly name: string };
	// The bot this chat talks to; "@" then lists the files of the folder it works in.
	readonly bot?: string;
	readonly hideEditor?: boolean;
	readonly history?: readonly string[];
	readonly onEditorReady?: (editor: Editor) => void;
};

function PromptEditorArea({
	placeholder,
	ariaLabel,
	onVisualLineChange,
	skillIds,
	skills,
	harness,
	bot,
	history,
	onEditorReady,
}: {
	readonly placeholder?: string;
	readonly ariaLabel?: string;
	readonly onVisualLineChange?: (hasMultipleLines: boolean) => void;
	readonly skillIds?: readonly string[];
	readonly skills?: readonly string[];
	readonly harness?: { readonly id: string; readonly name: string };
	readonly bot?: string;
	readonly history?: readonly string[];
	readonly onEditorReady?: (editor: Editor) => void;
}): ReactElement {
	const { value, setValue, onSubmit, disabled, textareaRef } = usePromptInput();
	const historyIndexRef = useRef(-1);
	const [ready, setReady] = useState<Editor | null>(null);

	const handleHistoryKey = (event: KeyboardEvent<HTMLDivElement>): void => {
		if (!history || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
		if (event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
		const browsing = value !== '' && value === escapeMarkdown(history[historyIndexRef.current] ?? '');
		if (!browsing && (value !== '' || event.key === 'ArrowDown')) return;
		const index = browsing
			? historyIndexRef.current + (event.key === 'ArrowUp' ? -1 : 1)
			: history.length - 1;
		if (index < 0) return;
		historyIndexRef.current = index;
		setValue(escapeMarkdown(history[index] ?? ''));
		event.preventDefault();
	};

	const editor = (
		<div onKeyDownCapture={handleHistoryKey}>
			<TextEditor
				value={value}
				onValueChange={setValue}
				onSubmit={onSubmit}
				disabled={disabled}
				placeholder={placeholder}
				ariaLabel={ariaLabel}
				onVisualLineChange={onVisualLineChange}
				onEditorReady={(editor) => {
					// ponytail: PromptInput uses this ref to focus the editor and locate its container
					textareaRef.current = editor.view.dom as unknown as HTMLTextAreaElement;
					setReady(editor);
					onEditorReady?.(editor);
				}}
				className="max-h-[34vh] min-h-6 overflow-y-auto text-base leading-6 text-foreground"
			/>
		</div>
	);

	return skillIds ? (
		<PromptSlash skillIds={skillIds} allowed={skills} harness={harness}>
			<PromptFolders editor={ready} bot={bot}>
				{editor}
			</PromptFolders>
		</PromptSlash>
	) : (
		editor
	);
}

function PromptEditor({
	placeholder,
	ariaLabel,
	skillIds,
	skills,
	harness,
	bot,
	expanded,
	value,
	hideEditor,
	history,
	onEditorReady,
	...props
}: PromptEditorProps): ReactElement {
	const [hasMultipleVisualLines, setHasMultipleVisualLines] = useState(false);
	const autoExpand = expanded === undefined;

	return (
		<PromptInput
			expanded={expanded ?? (value !== '' && hasMultipleVisualLines)}
			value={value}
			{...props}
		>
			{hideEditor ? null : <PromptEditorArea
				placeholder={placeholder}
				ariaLabel={ariaLabel}
				onVisualLineChange={autoExpand ? setHasMultipleVisualLines : undefined}
				skillIds={skillIds}
				skills={skills}
				harness={harness}
				bot={bot}
				history={history}
				onEditorReady={onEditorReady}
			/>}
		</PromptInput>
	);
}

export { PromptEditor };
