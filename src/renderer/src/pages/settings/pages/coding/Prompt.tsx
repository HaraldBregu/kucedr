import { useState } from 'react';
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type CodingSignInStep = Extract<CodingAuthEvent, { type: 'prompt' } | { type: 'device-code' }>;

export function CodingPrompt({
	name,
	step,
	onAnswer,
	onCancel,
}: {
	readonly name: string;
	readonly step: CodingSignInStep | null;
	readonly onAnswer: (answer: string) => void;
	readonly onCancel: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [answer, setAnswer] = useState('');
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
									: t('settings.coding.deviceCode', { url: step.verificationUri })}
							</DialogDescription>
						</DialogHeader>
						{step.type === 'device-code' ? (
							<p className="text-center font-mono text-2xl tracking-widest select-all">{step.userCode}</p>
						) : step.options ? (
							<Select value={answer} onValueChange={(next) => setAnswer(next ?? '')}>
								<SelectTrigger className="w-full" aria-label={step.message}>
									<SelectValue placeholder={t('settings.coding.choose')} />
								</SelectTrigger>
								<SelectContent>
									{step.options.map((option) => (
										<SelectItem key={option} value={option}>
											{option}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						) : (
							<Input
								aria-label={step.message}
								autoComplete="off"
								autoFocus
								spellCheck={false}
								value={answer}
								onChange={(event) => setAnswer(event.target.value)}
							/>
						)}
						<DialogFooter>
							<Button type="button" variant="outline" onClick={onCancel}>
								{t('common.cancel')}
							</Button>
							{step.type === 'prompt' ? (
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
