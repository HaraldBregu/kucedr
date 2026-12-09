import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { SpecialistInfo, SpecialistMissing, SpecialistReview, SpecialistsState } from '@shared/specialists';
import { Review } from './Review';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../../components';

export function Specialist({ workspaceId }: { readonly workspaceId: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [state, setState] = useState<SpecialistsState>();
	const [error, setError] = useState('');
	const [review, setReview] = useState<SpecialistReview>();

	const load = useCallback(
		(): Promise<void> =>
			window.workspaces.specialists(workspaceId).then(setState, () => {
				setState(undefined);
				setError(t('settings.workspaces.specialist.loadError'));
			}),
		[workspaceId, t]
	);
	useEffect(() => {
		setError('');
		void load();
	}, [load]);

	const save = (info: SpecialistInfo | null): void => {
		setError('');
		void window.workspaces
			.setSpecialist(workspaceId, info?.name ?? null, info?.hash)
			.catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
			.then(load);
	};
	const fail = (cause: unknown): void => setError(cause instanceof Error ? cause.message : String(cause));
	const choose = (): void => {
		setError('');
		void window.workspaces.reviewSpecialist().then((next) => next && setReview(next), fail);
	};
	const send = (name: string): void => {
		setError('');
		void window.workspaces.exportSpecialist(name).catch(fail);
	};
	const missing = ({ kind, id, version, found }: SpecialistMissing): string =>
		kind === 'model'
			? t('settings.workspaces.specialist.missingModel', { id })
			: kind === 'mcp'
			? t('settings.workspaces.specialist.missingMcp', { id })
			: kind === 'mode'
			? t('settings.workspaces.specialist.missingMode', { id })
			: kind === 'tool'
			? t('settings.workspaces.specialist.missingTool', { id })
			: found === undefined
				? t('settings.workspaces.specialist.missingSkill', { id: [id, version].filter(Boolean).join(' ') })
				: t(found ? 'settings.workspaces.specialist.missingRange' : 'settings.workspaces.specialist.missingVersion', { id, version, found });
	const stale = state?.active && !state.specialists.some((info) => info.active);

	return (
		<SettingsSection
			title={t('settings.workspaces.specialist.title')}
			description={t('settings.workspaces.specialist.description', { folder: state?.folder ?? '' })}
		>
			{review ? (
				<Review
					review={review}
					onDone={() => {
						setReview(undefined);
						void load();
					}}
					onError={setError}
				/>
			) : (
				<Button type="button" variant="outline" size="sm" className="self-start" onClick={choose}>
					{t('settings.workspaces.specialist.import')}
				</Button>
			)}
			{stale && (
				<SettingsNotice variant="destructive">
					<span className="flex flex-wrap items-center gap-2">
						{t('settings.workspaces.specialist.stale', { name: state.active })}
						<Button type="button" variant="outline" size="sm" onClick={() => save(null)}>
							{t('settings.workspaces.specialist.turnOff')}
						</Button>
					</span>
				</SettingsNotice>
			)}
			{state?.specialists.length === 0 && (
				<SettingsPanel>
					<SettingsRow title={t('settings.workspaces.specialist.empty')} />
				</SettingsPanel>
			)}
			{state?.specialists.map((info) => {
				const { manifest } = info;
				if (!manifest)
					return (
						<SettingsPanel key={info.name}>
							<SettingsRow
								title={info.name}
								description={t('settings.workspaces.specialist.invalid', { reason: info.error })}
							/>
						</SettingsPanel>
					);
				const skills = manifest.requires?.skills;
				const tools = manifest.requires?.tools;
				const mcp = manifest.requires?.mcp;
				return (
					<SettingsPanel key={info.name}>
						<SettingsRow
							title={manifest.title}
							description={[
								manifest.description,
								t('settings.workspaces.specialist.version', {
									version: manifest.version,
									hash: info.hash?.slice(0, 12),
								}),
							]
								.filter(Boolean)
								.join(' · ')}
							actionClassName="w-auto justify-end"
							actions={
								<span className="flex items-center gap-2">
									{info.missing.length > 0 && (
										<span className="text-xs text-destructive">{t('settings.workspaces.specialist.incomplete')}</span>
									)}
									<Button type="button" variant="outline" size="sm" onClick={() => send(info.name)}>
										{t('settings.workspaces.specialist.export')}
									</Button>
									<Switch
										aria-label={manifest.title}
										checked={info.active}
										disabled={!info.active && info.missing.length > 0}
										onCheckedChange={(next) => save(next ? info : null)}
									/>
								</span>
							}
						/>
						{info.missing.map((item) => (
							<SettingsRow
								key={`${item.kind}:${item.id}`}
								title={missing(item)}
								description={t(
									info.active
										? 'settings.workspaces.specialist.broken'
										: 'settings.workspaces.specialist.blocked'
								)}
							/>
						))}
						{skills && (
							<SettingsRow
								title={t('settings.workspaces.specialist.skills')}
								description={
									skills.length > 0
										? t('settings.workspaces.specialist.skillsOnly', {
												items: skills.map((skill) => [skill.id, skill.version].filter(Boolean).join(' ')).join(', '),
											})
										: t('settings.workspaces.specialist.skillsNone')
								}
							/>
						)}
						{manifest.model && (
							<SettingsRow
								title={t('settings.workspaces.specialist.model')}
								description={t('settings.workspaces.specialist.modelUsed', {
									model: `${manifest.model.providerId}/${manifest.model.modelId}`,
								})}
							/>
						)}
						{mcp && (
							<SettingsRow
								title={t('settings.workspaces.specialist.mcp')}
								description={t('settings.workspaces.specialist.mcpOnly', { items: mcp.join(', ') || '-' })}
							/>
						)}
						{manifest.modes && (
							<SettingsRow
								title={t('settings.workspaces.specialist.modes')}
								description={t('settings.workspaces.specialist.modesOnly', { items: manifest.modes.join(', ') || '-' })}
							/>
						)}
						{tools && (tools.allow || tools.deny?.length) ? (
							<SettingsRow
								title={t('settings.workspaces.specialist.tools')}
								description={[
									tools.allow && t('settings.workspaces.specialist.toolsAllow', { items: tools.allow.join(', ') }),
									tools.deny?.length && t('settings.workspaces.specialist.toolsDeny', { items: tools.deny.join(', ') }),
								]
									.filter(Boolean)
									.join(' ')}
							/>
						) : null}
						{info.instructions && (
							<SettingsRow
								title={t('settings.workspaces.specialist.instructions')}
								description={
									<span className="block max-h-40 overflow-y-auto whitespace-pre-wrap">{info.instructions}</span>
								}
							/>
						)}
						{!skills && !manifest.model && !mcp && !manifest.modes && !tools?.allow && !tools?.deny?.length && !info.instructions && (
							<SettingsRow title={t('settings.workspaces.specialist.none')} />
						)}
					</SettingsPanel>
				);
			})}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</SettingsSection>
	);
}
