import { useEffect, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { ModelPriceOverride } from '@shared/model_types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../components';

const fields = ['input', 'cachedInput', 'cacheWrite', 'output', 'from'] as const;
type Draft = Record<(typeof fields)[number], string>;

const toDraft = (value: ModelPriceOverride | null): Draft =>
	Object.fromEntries(fields.map((field) => [field, value?.[field]?.toString() ?? ''])) as Draft;

export function Override({ providerId, modelId }: { providerId: string; modelId: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [saved, setSaved] = useState<ModelPriceOverride | null>();
	const [draft, setDraft] = useState<Draft>(toDraft(null));
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState('');
	useEffect(() => {
		let active = true;
		void window.app.getPriceOverride(providerId, modelId).then(
			(value) => {
				if (!active) return;
				setSaved(value);
				setDraft(toDraft(value));
			},
			() => {
				if (active) setError('loadError');
			}
		);
		return () => {
			active = false;
		};
	}, [providerId, modelId]);

	const save = async (value: Parameters<typeof window.app.setPriceOverride>[2]): Promise<void> => {
		setSaving(true);
		setError('');
		try {
			const next = await window.app.setPriceOverride(providerId, modelId, value);
			setSaved(next);
			setDraft(toDraft(next));
		} catch {
			setError('saveError');
		} finally {
			setSaving(false);
		}
	};
	const submit = (event: FormEvent): void => {
		event.preventDefault();
		void save({
			input: Number(draft.input),
			output: Number(draft.output),
			...(draft.cachedInput && { cachedInput: Number(draft.cachedInput) }),
			...(draft.cacheWrite && { cacheWrite: Number(draft.cacheWrite) }),
			...(draft.from && { from: draft.from }),
		});
	};
	const ready = saved !== undefined && !saving;
	const dirty = fields.some((field) => draft[field] !== toDraft(saved ?? null)[field]);

	return (
		<form onSubmit={submit}>
			<SettingsSection
				title={t('settings.models.override.title')}
				description={t('settings.models.override.description')}
				action={
					<div className="flex items-center gap-2">
						{saved && (
							<Button type="button" size="sm" variant="ghost" disabled={!ready} onClick={() => void save(null)}>
								{t('settings.models.override.clear')}
							</Button>
						)}
						<Button
							type="submit"
							size="sm"
							variant="outline"
							disabled={!ready || !dirty || !draft.input || !draft.output}
						>
							{t('settings.models.override.save')}
						</Button>
					</div>
				}
			>
				{error && (
					<SettingsNotice variant="destructive">{t(`settings.models.override.${error}`)}</SettingsNotice>
				)}
				<SettingsPanel>
					{fields.map((field) => (
						<SettingsRow
							key={field}
							title={t(`settings.models.override.${field}`)}
							actions={
								<Input
									type={field === 'from' ? 'date' : 'number'}
									min={0}
									max={10_000}
									step="any"
									className="w-40"
									aria-label={t(`settings.models.override.${field}`)}
									value={draft[field]}
									disabled={!ready}
									onChange={(event) => setDraft({ ...draft, [field]: event.target.value })}
								/>
							}
						/>
					))}
				</SettingsPanel>
			</SettingsSection>
		</form>
	);
}
