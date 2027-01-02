import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { MessageCircleQuestion } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { AgentUserInputAnswer, AgentUserInputQuestion } from '@/lib/compat';
import { RUN_BUDGET_QUESTION_ID, RUN_BUDGET_TOOL_PREFIX } from '@shared/agent_types';
import type { AgentToolPart, PendingUserInput } from '../context';

function resultFromTool(tool: AgentToolPart): {
	status: 'resolved' | 'interrupted';
	answers: AgentUserInputAnswer[];
} | undefined {
	let value = tool.output;
	if (typeof value === 'string') {
		try {
			value = JSON.parse(value);
		} catch {
			return undefined;
		}
	}
	if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
	const result = value as { status?: unknown; answers?: unknown };
	if (result.status !== 'resolved' && result.status !== 'interrupted') return undefined;
	return {
		status: result.status,
		answers: Array.isArray(result.answers) ? (result.answers as AgentUserInputAnswer[]) : [],
	};
}

export function UserInputCard({
	tool,
	pending,
}: {
	readonly tool: AgentToolPart;
	readonly pending?: PendingUserInput;
}): ReactElement | null {
	const { t } = useTranslation();
	const questions = (pending?.questions ??
		(tool.input as { questions?: AgentUserInputQuestion[] } | undefined)?.questions ??
		[]) as AgentUserInputQuestion[];
	const result = useMemo(() => resultFromTool(tool), [tool]);
	const [step, setStep] = useState(0);
	const [selected, setSelected] = useState<Record<string, string>>({});
	const [other, setOther] = useState<Record<string, string>>({});
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState('');
	const resolvedRef = useRef<HTMLDivElement>(null);
	const answeredRef = useRef(false);
	const legendRef = useRef<HTMLParagraphElement>(null);
	useEffect(() => {
		if (result && answeredRef.current) resolvedRef.current?.focus({ preventScroll: true });
		if (result) answeredRef.current = false;
	}, [result]);
	useEffect(() => {
		if (step > 0) legendRef.current?.focus();
	}, [step]);
	if (questions.length === 0) return null;

	if (result) {
		return (
			<Card className="max-w-2xl gap-3 border-border/70 py-4">
				<CardHeader className="px-4">
					<div ref={resolvedRef} tabIndex={-1} className="outline-none">
						<CardTitle className="text-sm">
							{result.status === 'resolved' ? t('chat.questions.choices', 'Your choices') : t('chat.questions.interrupted', 'Questions interrupted')}
						</CardTitle>
					</div>
				</CardHeader>
				<CardContent className="space-y-2 px-4 text-sm">
					{questions.map((question) => {
						const answer = result.answers.find((candidate) => candidate.questionId === question.id);
						return (
						<div key={question.id}>
							<span className="block font-medium">{question.question}</span>
							<span className="text-muted-foreground">
								{answer?.answer ?? t('chat.questions.unanswered', 'Interrupted before an answer was submitted.')}
							</span>
						</div>
						);
					})}
				</CardContent>
			</Card>
		);
	}

	if (!pending) return null;

	const many = questions.length > 1;
	const last = step === questions.length - 1;
	const question = questions[step];
	const answerFor = (id: string): string =>
		(selected[id] === '__other__' ? (other[id] ?? '') : (selected[id] ?? '')).trim();
	const goTo = (index: number): void => {
		setError('');
		setStep(index);
	};

	const sendAnswers = async (answers: AgentUserInputAnswer[]): Promise<void> => {
		answeredRef.current = true;
		setSubmitting(true);
		setError('');
		try {
			const accepted = await window.agent.respondUserInput(pending, answers);
			answeredRef.current &&= accepted;
			if (!accepted) setError(t('chat.questions.expired', 'These questions are no longer active. Stop and retry.'));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : t('chat.questions.failed', 'Could not submit these answers.'));
		} finally {
			setSubmitting(false);
		}
	};

	const submit = async (event: FormEvent): Promise<void> => {
		event.preventDefault();
		if (!answerFor(question.id)) {
			setError(t('chat.questions.choose', 'Choose an answer, or complete the Other field.'));
			return;
		}
		if (!last) {
			goTo(step + 1);
			return;
		}
		const answers = questions.map((candidate) => ({
			questionId: candidate.id,
			answer: answerFor(candidate.id),
		}));
		await sendAnswers(answers);
	};

	if (pending.toolCallId.startsWith(RUN_BUDGET_TOOL_PREFIX) && question.id === RUN_BUDGET_QUESTION_ID) {
		return (
			<Card size="sm" className="max-w-2xl border-info/30" role="group" aria-label={t('settings.runBudget.paused')}>
				<CardHeader>
					<CardTitle>{t('settings.runBudget.paused')}</CardTitle>
				</CardHeader>
				<CardContent>
					<p className="text-sm">{question.question}</p>
					{error && <p role="alert" className="text-sm text-destructive">{error}</p>}
				</CardContent>
				<CardFooter className="justify-end gap-2">
					{(['Stop', 'Continue'] as const).map((answer) => (
						<Button key={answer} type="button" size="sm" variant={answer === 'Stop' ? 'outline' : 'default'}
							disabled={submitting} onClick={() => void sendAnswers([{ questionId: question.id, answer }])}>
							{t(answer === 'Stop' ? 'settings.runBudget.stop' : 'settings.runBudget.continue')}
						</Button>
					))}
				</CardFooter>
			</Card>
		);
	}

	const choose = (label: string): void => {
		setError('');
		setSelected((current) => ({ ...current, [question.id]: label }));
		if (!last) {
			goTo(step + 1);
			return;
		}
		void sendAnswers(
			questions.map((candidate) => ({
				questionId: candidate.id,
				answer: candidate.id === question.id ? label : answerFor(candidate.id),
			}))
		);
	};

	return (
		<Card size="sm" className="max-w-2xl" role="group" aria-label={t('chat.questions.title', 'Needs your input')}>
			<CardContent className="space-y-2">
				<div className="flex items-center gap-1.5 text-xs text-muted-foreground">
					<MessageCircleQuestion className="size-3.5" />
					{t('chat.questions.title', 'Needs your input')}
					{many ? (
						<span className="ml-auto">
							{t('chat.questions.position', { step: step + 1, total: questions.length, defaultValue: '{{step}} of {{total}}' })}
						</span>
					) : null}
				</div>
				<p ref={legendRef} tabIndex={-1} className="font-medium outline-none">
					{question.question}
				</p>
				<div className="flex flex-wrap gap-1.5">
					{question.options.map((option, index) => (
						<Button
							key={option.label}
							type="button"
							size="sm"
							variant={index === 0 ? 'default' : 'outline'}
							title={option.description}
							disabled={submitting}
							onClick={() => choose(option.label)}
						>
							{option.label}
						</Button>
					))}
					<Button
						type="button"
						size="sm"
						variant="outline"
						aria-pressed={selected[question.id] === '__other__'}
						disabled={submitting}
						onClick={() => {
							setError('');
							setSelected((current) => ({ ...current, [question.id]: '__other__' }));
						}}
					>
						{t('command.categories.other', 'Other')}
					</Button>
					{step > 0 ? (
						<Button type="button" variant="ghost" size="sm" disabled={submitting} onClick={() => goTo(step - 1)}>
							{t('start.back', 'Back')}
						</Button>
					) : null}
				</div>
				{selected[question.id] === '__other__' ? (
					<form className="flex gap-1.5" onSubmit={(event) => void submit(event)}>
						<Input
							type="text"
							autoFocus
							aria-label={t('chat.questions.otherAnswer', { question: question.header, defaultValue: '{{question}} other answer' })}
							value={other[question.id] ?? ''}
							disabled={submitting}
							onChange={(event) =>
								setOther((current) => ({ ...current, [question.id]: event.target.value }))
							}
						/>
						<Button type="submit" size="sm" disabled={submitting}>
							{submitting ? t('chat.questions.submitting', 'Submitting…') : last ? t('start.continue', 'Continue') : t('chat.questions.next', 'Next')}
						</Button>
					</form>
				) : null}
				<p aria-live="polite" className="text-sm text-destructive">{error}</p>
			</CardContent>
		</Card>
	);
}
