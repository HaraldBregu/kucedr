import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingAuthEvent } from '@shared/coding_types';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command';
import { CodingSavedKeys } from './Saved';

export type CodingSignInStep = Extract<
	CodingAuthEvent,
	{ type: 'prompt' } | { type: 'device-code' } | { type: 'auth-url' }
>;

export function CodingPrompt({
	name,
	step,
	onAnswer,
	onCancel,
}: {
	readonly name: string;
	readonly step: CodingSignInStep | null;
	readonly onAnswer: (answer: string, provider?: string) => void;
	readonly onCancel: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [answer, setAnswer] = useState('');
	useEffect(() => setAnswer(''), [step]);
	const submit = (): void => {
		onAnswer(answer.trim());
		setAnswer('');
	};

	return (
		<Dialog open={step !== null} onOpenChange={(open) => !open && onCancel()}>
			{step && (
				<DialogContent>
					<form
						className="grid gap-4"
						onSubmit={(event) => {
							event.preventDefault();
							submit();
						}}
					>
						<DialogHeader>
							<DialogTitle>{t('settings.coding.signInTitle', { name })}</DialogTitle>
							<DialogDescription>
								{step.type === 'prompt'
									? step.message
									: step.type === 'auth-url'
										? step.instructions
										: t('settings.coding.deviceCode', { url: step.verificationUri })}
							</DialogDescription>
						</DialogHeader>
						{step.type === 'auth-url' ? null : step.type === 'device-code' ? (
							<p className="text-center font-mono text-2xl tracking-widest select-all">{step.userCode}</p>
						) : step.options ? (
							<Command className="rounded-md border">
								<CommandInput placeholder={t('settings.coding.choose')} aria-label={step.message} />
								<CommandList className="max-h-64">
									<CommandEmpty>{t('settings.coding.noMatches')}</CommandEmpty>
									{step.options.map((option) => (
										<CommandItem key={option} value={option} onSelect={() => onAnswer(option)}>
											{option}
										</CommandItem>
									))}
								</CommandList>
							</Command>
						) : (
							<>
								{step.saved ? (
									<CodingSavedKeys
										saved={step.saved}
										onPick={(provider) => {
											setAnswer('');
											onAnswer('', provider);
										}}
									/>
								) : null}
								<Input
									aria-label={step.message}
									autoComplete="off"
									autoFocus
									spellCheck={false}
									type={step.secret ? 'password' : 'text'}
									value={answer}
									onChange={(event) => setAnswer(event.target.value)}
								/>
							</>
						)}
						<DialogFooter>
							<Button type="button" variant="outline" onClick={onCancel}>
								{t('common.cancel')}
							</Button>
							{step.type === 'prompt' && !step.options ? (
								<Button type="submit" disabled={!answer.trim()}>
									{t('settings.coding.continue')}
								</Button>
							) : null}
						</DialogFooter>
					</form>
				</DialogContent>
			)}
		</Dialog>
	);
}
