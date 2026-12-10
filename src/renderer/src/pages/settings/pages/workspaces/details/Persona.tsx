import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import type { PersonaInfo, PersonaMissing, PersonaReview, PersonasState } from '@shared/personas';
import { Review } from './Review';
import { SettingsNotice, SettingsPanel, SettingsRow, SettingsSection } from '../../../components';

export function Persona({ workspaceId }: { readonly workspaceId: string }): React.JSX.Element {
	const { t } = useTranslation();
	const [state, setState] = useState<PersonasState>();
	const [error, setError] = useState('');
	const [review, setReview] = useState<PersonaReview>();

	const load = useCallback(
		(): Promise<void> =>
			window.workspaces.personas(workspaceId).then(setState, () => {
				setState(undefined);
				setError(t('settings.workspaces.persona.loadError'));
			}),
		[workspaceId, t]
	);
	useEffect(() => {
		setError('');
		void load();
	}, [load]);

	const save = (info: PersonaInfo | null): void => {
		setError('');
		void window.workspaces
			.setPersona(workspaceId, info?.name ?? null, info?.hash)
			.catch((cause: unknown) => setError(cause instanceof Error ? cause.message : String(cause)))
			.then(load);
	};
	const fail = (cause: unknown): void => setError(cause instanceof Error ? cause.message : String(cause));
	const choose = (): void => {
		setError('');
		void window.workspaces.reviewPersona().then((next) => next && setReview(next), fail);
	};
	const send = (name: string): void => {
		setError('');
		void window.workspaces.exportPersona(name).catch(fail);
	};
	const missing = ({ kind, id, version, found }: PersonaMissing): string =>
		kind === 'model'
			? t('settings.workspaces.persona.missingModel', { id })
			: kind === 'mcp'
			? t('settings.workspaces.persona.missingMcp', { id })
			: kind === 'mode'
			? t('settings.workspaces.persona.missingMode', { id })
			: kind === 'tool'
			? t('settings.workspaces.persona.missingTool', { id })
			: found === undefined
				? t('settings.workspaces.persona.missingSkill', { id: [id, version].filter(Boolean).join(' ') })
				: t(found ? 'settings.workspaces.persona.missingRange' : 'settings.workspaces.persona.missingVersion', { id, version, found });
	const stale = state?.active && !state.personas.some((info) => info.active);

	return (
		<SettingsSection
			title={t('settings.workspaces.persona.title')}
			description={t('settings.workspaces.persona.description', { folder: state?.folder ?? '' })}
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
					{t('settings.workspaces.persona.import')}
				</Button>
			)}
			{stale && (
				<SettingsNotice variant="destructive">
					<span className="flex flex-wrap items-center gap-2">
						{t('settings.workspaces.persona.stale', { name: state.active })}
						<Button type="button" variant="outline" size="sm" onClick={() => save(null)}>
							{t('settings.workspaces.persona.turnOff')}
						</Button>
					</span>
				</SettingsNotice>
			)}
			{state?.personas.length === 0 && (
				<SettingsPanel>
					<SettingsRow title={t('settings.workspaces.persona.empty')} />
				</SettingsPanel>
			)}
			{state?.personas.map((info) => {
				const { manifest } = info;
				if (!manifest)
					return (
						<SettingsPanel key={info.name}>
							<SettingsRow
								title={info.name}
								description={t('settings.workspaces.persona.invalid', { reason: info.error })}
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
								t('settings.workspaces.persona.version', {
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
										<span className="text-xs text-destructive">{t('settings.workspaces.persona.incomplete')}</span>
									)}
									<Button type="button" variant="outline" size="sm" onClick={() => send(info.name)}>
										{t('settings.workspaces.persona.export')}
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
										? 'settings.workspaces.persona.broken'
										: 'settings.workspaces.persona.blocked'
								)}
							/>
						))}
						{skills && (
							<SettingsRow
								title={t('settings.workspaces.persona.skills')}
								description={
									skills.length > 0
										? t('settings.workspaces.persona.skillsOnly', {
												items: skills.map((skill) => [skill.id, skill.version].filter(Boolean).join(' ')).join(', '),
											})
										: t('settings.workspaces.persona.skillsNone')
								}
							/>
						)}
						{manifest.model && (
							<SettingsRow
								title={t('settings.workspaces.persona.model')}
								description={t('settings.workspaces.persona.modelUsed', {
									model: `${manifest.model.providerId}/${manifest.model.modelId}`,
								})}
							/>
						)}
						{mcp && (
							<SettingsRow
								title={t('settings.workspaces.persona.mcp')}
								description={t('settings.workspaces.persona.mcpOnly', { items: mcp.join(', ') || '-' })}
							/>
						)}
						{manifest.modes && (
							<SettingsRow
								title={t('settings.workspaces.persona.modes')}
								description={t('settings.workspaces.persona.modesOnly', { items: manifest.modes.join(', ') || '-' })}
							/>
						)}
						{tools && (tools.allow || tools.deny?.length) ? (
							<SettingsRow
								title={t('settings.workspaces.persona.tools')}
								description={[
									tools.allow && t('settings.workspaces.persona.toolsAllow', { items: tools.allow.join(', ') }),
									tools.deny?.length && t('settings.workspaces.persona.toolsDeny', { items: tools.deny.join(', ') }),
								]
									.filter(Boolean)
									.join(' ')}
							/>
						) : null}
						{info.instructions && (
							<SettingsRow
								title={t('settings.workspaces.persona.instructions')}
								description={
									<span className="block max-h-40 overflow-y-auto whitespace-pre-wrap">{info.instructions}</span>
								}
							/>
						)}
						{!skills && !manifest.model && !mcp && !manifest.modes && !tools?.allow && !tools?.deny?.length && !info.instructions && (
							<SettingsRow title={t('settings.workspaces.persona.none')} />
						)}
					</SettingsPanel>
				);
			})}
			{error && <SettingsNotice variant="destructive">{error}</SettingsNotice>}
		</SettingsSection>
	);
}
