import { useState, type ReactElement } from 'react';
import type { Editor } from '@tiptap/react';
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
	// The coding agent that answers in this chat; the slash menu then lists its commands.
	readonly harness?: { readonly id: string; readonly name: string };
	readonly hideEditor?: boolean;
	readonly onEditorReady?: (editor: Editor) => void;
};

function PromptEditorArea({
	placeholder,
	ariaLabel,
	onVisualLineChange,
	skillIds,
	harness,
	onEditorReady,
}: {
	readonly placeholder?: string;
	readonly ariaLabel?: string;
	readonly onVisualLineChange?: (hasMultipleLines: boolean) => void;
	readonly skillIds?: readonly string[];
	readonly harness?: { readonly id: string; readonly name: string };
	readonly onEditorReady?: (editor: Editor) => void;
}): ReactElement {
	const { value, setValue, onSubmit, disabled, textareaRef } = usePromptInput();

	const editor = (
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
				onEditorReady?.(editor);
			}}
			className="max-h-[34vh] min-h-6 overflow-y-auto text-base leading-6 text-foreground"
		/>
	);

	return skillIds ? (
		<PromptSlash skillIds={skillIds} harness={harness}>
			<PromptFolders value={value} onValueChange={setValue}>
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
	harness,
	expanded,
	value,
	hideEditor,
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
				harness={harness}
				onEditorReady={onEditorReady}
			/>}
		</PromptInput>
	);
}

export { PromptEditor };
