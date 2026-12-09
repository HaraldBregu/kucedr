import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import type { PresetOption } from '@shared/orchestrator';
import { SettingsPanel, SettingsRow } from '../../components';

interface EditorProps {
	readonly options: readonly PresetOption[];
	readonly label: (option: PresetOption) => string;
	readonly onSave: (name: string, ids: readonly string[]) => Promise<void>;
}

export function Editor({ options, label, onSave }: EditorProps): React.JSX.Element {
	const { t } = useTranslation();
	const [name, setName] = useState('');
	const [chosen, setChosen] = useState<readonly string[]>([]);

	const toggle = (id: string, on: boolean): void =>
		setChosen((current) => (on ? [...current, id] : current.filter((entry) => entry !== id)));

	return (
		<SettingsPanel>
			<SettingsRow
				title={t('settings.orchestrator.new.title')}
				description={t('settings.orchestrator.new.description')}
				actions={
					<Input
						aria-label={t('settings.orchestrator.new.name')}
						placeholder={t('settings.orchestrator.new.name')}
						maxLength={60}
						value={name}
						onChange={(event) => setName(event.target.value)}
					/>
				}
			/>
			{options.map((option) => (
				<SettingsRow
					key={option.id}
					title={label(option)}
					actions={
						<Checkbox
							aria-label={label(option)}
							checked={chosen.includes(option.id)}
							onCheckedChange={(next) => toggle(option.id, next === true)}
						/>
					}
				/>
			))}
			<SettingsRow
				title=""
				actions={
					<Button
						disabled={name.trim() === '' || chosen.length === 0}
						onClick={() =>
							void onSave(name, chosen).then(() => {
								setName('');
								setChosen([]);
							})
						}
					>
						{t('settings.orchestrator.new.save')}
					</Button>
				}
			/>
		</SettingsPanel>
	);
}
