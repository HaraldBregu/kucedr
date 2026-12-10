import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { PersonaReview } from '@shared/personas';
import { SettingsNotice, SettingsPanel, SettingsRow } from '../../../components';

export function Review({
	review,
	onDone,
	onError,
}: {
	readonly review: PersonaReview;
	readonly onDone: () => void;
	readonly onError: (message: string) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [replacing, setReplacing] = useState(false);
	const { manifest, instructions, hash } = review.persona;
	const skills = manifest.requires?.skills;
	const tools = manifest.requires?.tools;
	const mcp = manifest.requires?.mcp;
	const install = (): void => {
		if (review.exists && !replacing) return setReplacing(true);
		void window.workspaces
			.importPersona(hash, review.exists)
			.then(onDone, (cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)));
	};

	return (
		<SettingsPanel>
			<SettingsRow
				title={t('settings.workspaces.persona.review.title', { title: manifest.title })}
				description={[manifest.name, manifest.version, hash.slice(0, 12)].join(' · ')}
			/>
			<SettingsRow title={t('settings.workspaces.persona.review.untrusted')} />
			{manifest.description && (
				<SettingsRow title={t('settings.workspaces.persona.review.about')} description={manifest.description} />
			)}
			<SettingsRow
				title={t('settings.workspaces.persona.skills')}
				description={
					skills?.length
						? skills.map((skill) => [skill.id, skill.version].filter(Boolean).join(' ')).join(', ')
						: t('settings.workspaces.persona.review.noSkills')
				}
			/>
			<SettingsRow
				title={t('settings.workspaces.persona.tools')}
				description={
					[
						tools?.allow && t('settings.workspaces.persona.review.allow', { items: tools.allow.join(', ') }),
						tools?.deny?.length && t('settings.workspaces.persona.review.deny', { items: tools.deny.join(', ') }),
					]
						.filter(Boolean)
						.join(' ') || t('settings.workspaces.persona.review.noTools')
				}
			/>
			<SettingsRow
				title={t('settings.workspaces.persona.model')}
				description={
					manifest.model
						? `${manifest.model.providerId}/${manifest.model.modelId}`
						: t('settings.workspaces.persona.review.noModel')
				}
			/>
			<SettingsRow
				title={t('settings.workspaces.persona.mcp')}
				description={mcp ? mcp.join(', ') || '-' : t('settings.workspaces.persona.review.noMcp')}
			/>
			<SettingsRow
				title={t('settings.workspaces.persona.modes')}
				description={manifest.modes ? manifest.modes.join(', ') || '-' : t('settings.workspaces.persona.review.noModes')}
			/>
			<SettingsRow
				title={t('settings.workspaces.persona.instructions')}
				description={
					<span className="block max-h-60 overflow-y-auto whitespace-pre-wrap">
						{instructions || t('settings.workspaces.persona.review.noInstructions')}
					</span>
				}
			/>
			{review.missing.length > 0 && (
				<SettingsNotice>{t('settings.workspaces.persona.review.incomplete')}</SettingsNotice>
			)}
			{replacing && (
				<SettingsNotice variant="destructive">
					{t('settings.workspaces.persona.review.replace', { name: manifest.name })}
				</SettingsNotice>
			)}
			<SettingsRow
				title=""
				actionClassName="w-auto justify-end"
				actions={
					<span className="flex gap-2">
						<Button type="button" variant="outline" size="sm" onClick={onDone}>
							{t('settings.workspaces.persona.review.cancel')}
						</Button>
						<Button type="button" size="sm" variant={replacing ? 'destructive' : 'default'} onClick={install}>
							{t(
								replacing
									? 'settings.workspaces.persona.review.confirmReplace'
									: 'settings.workspaces.persona.review.install'
							)}
						</Button>
					</span>
				}
			/>
		</SettingsPanel>
	);
}
