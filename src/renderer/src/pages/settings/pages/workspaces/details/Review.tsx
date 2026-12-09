import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import type { SpecialistReview } from '@shared/specialists';
import { SettingsNotice, SettingsPanel, SettingsRow } from '../../../components';

export function Review({
	review,
	onDone,
	onError,
}: {
	readonly review: SpecialistReview;
	readonly onDone: () => void;
	readonly onError: (message: string) => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [replacing, setReplacing] = useState(false);
	const { manifest, instructions, hash } = review.specialist;
	const skills = manifest.requires?.skills;
	const tools = manifest.requires?.tools;
	const mcp = manifest.requires?.mcp;
	const install = (): void => {
		if (review.exists && !replacing) return setReplacing(true);
		void window.workspaces
			.importSpecialist(hash, review.exists)
			.then(onDone, (cause: unknown) => onError(cause instanceof Error ? cause.message : String(cause)));
	};

	return (
		<SettingsPanel>
			<SettingsRow
				title={t('settings.workspaces.specialist.review.title', { title: manifest.title })}
				description={[manifest.name, manifest.version, hash.slice(0, 12)].join(' · ')}
			/>
			<SettingsRow title={t('settings.workspaces.specialist.review.untrusted')} />
			{manifest.description && (
				<SettingsRow title={t('settings.workspaces.specialist.review.about')} description={manifest.description} />
			)}
			<SettingsRow
				title={t('settings.workspaces.specialist.skills')}
				description={
					skills?.length
						? skills.map((skill) => [skill.id, skill.version].filter(Boolean).join(' ')).join(', ')
						: t('settings.workspaces.specialist.review.noSkills')
				}
			/>
			<SettingsRow
				title={t('settings.workspaces.specialist.tools')}
				description={
					[
						tools?.allow && t('settings.workspaces.specialist.review.allow', { items: tools.allow.join(', ') }),
						tools?.deny?.length && t('settings.workspaces.specialist.review.deny', { items: tools.deny.join(', ') }),
					]
						.filter(Boolean)
						.join(' ') || t('settings.workspaces.specialist.review.noTools')
				}
			/>
			<SettingsRow
				title={t('settings.workspaces.specialist.model')}
				description={
					manifest.model
						? `${manifest.model.providerId}/${manifest.model.modelId}`
						: t('settings.workspaces.specialist.review.noModel')
				}
			/>
			<SettingsRow
				title={t('settings.workspaces.specialist.mcp')}
				description={mcp ? mcp.join(', ') || '-' : t('settings.workspaces.specialist.review.noMcp')}
			/>
			<SettingsRow
				title={t('settings.workspaces.specialist.modes')}
				description={manifest.modes ? manifest.modes.join(', ') || '-' : t('settings.workspaces.specialist.review.noModes')}
			/>
			<SettingsRow
				title={t('settings.workspaces.specialist.instructions')}
				description={
					<span className="block max-h-60 overflow-y-auto whitespace-pre-wrap">
						{instructions || t('settings.workspaces.specialist.review.noInstructions')}
					</span>
				}
			/>
			{review.missing.length > 0 && (
				<SettingsNotice>{t('settings.workspaces.specialist.review.incomplete')}</SettingsNotice>
			)}
			{replacing && (
				<SettingsNotice variant="destructive">
					{t('settings.workspaces.specialist.review.replace', { name: manifest.name })}
				</SettingsNotice>
			)}
			<SettingsRow
				title=""
				actionClassName="w-auto justify-end"
				actions={
					<span className="flex gap-2">
						<Button type="button" variant="outline" size="sm" onClick={onDone}>
							{t('settings.workspaces.specialist.review.cancel')}
						</Button>
						<Button type="button" size="sm" variant={replacing ? 'destructive' : 'default'} onClick={install}>
							{t(
								replacing
									? 'settings.workspaces.specialist.review.confirmReplace'
									: 'settings.workspaces.specialist.review.install'
							)}
						</Button>
					</span>
				}
			/>
		</SettingsPanel>
	);
}
