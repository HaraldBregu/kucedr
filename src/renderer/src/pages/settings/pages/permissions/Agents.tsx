import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Bot, History } from '@kucedr/icons';
import { AGENT_TOOL_PROFILE_IDS, type AgentToolProfileId } from '@shared/agent_tools';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
} from '../../components';
import { ORDERED_AGENT_TOOL_GROUPS } from '../assistant/tools/groups';

type Grants = Awaited<ReturnType<typeof window.agent.policyGrants>>;
type Uses = Awaited<ReturnType<typeof window.agent.policyUses>>;

const NAMES = new Map(
	ORDERED_AGENT_TOOL_GROUPS.flatMap((group) => group.tools.map(([name, id]) => [id, name] as const))
);

const Agents: React.FC = () => {
	const { t } = useTranslation();
	const [grants, setGrants] = useState<Grants | null>(null);
	const [uses, setUses] = useState<Uses>([]);
	const [error, setError] = useState<string | null>(null);
	const [revoking, setRevoking] = useState(false);

	useEffect(() => {
		Promise.all([window.agent.policyGrants(), window.agent.policyUses()])
			.then(([nextGrants, nextUses]) => {
				setGrants(nextGrants);
				setUses(nextUses);
			})
			.catch((cause: unknown) => {
				setError(cause instanceof Error ? cause.message : String(cause));
			});
	}, []);

	const toolName = (id: string): string => {
		const name = NAMES.get(id);
		return name ? t(`agentTools.names.${name}`, { defaultValue: name }) : id;
	};

	const revoke = (profileId: AgentToolProfileId): void => {
		setRevoking(true);
		setError(null);
		window.agent
			.policyRevoke(profileId)
			.then(setGrants)
			.catch((cause: unknown) => {
				setError(cause instanceof Error ? cause.message : String(cause));
			})
			.finally(() => setRevoking(false));
	};

	return (
		<>
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			{grants && (
				<SettingsSection
					title={t('settings.permissions.agentsTitle')}
					description={t('settings.permissions.agentsDescription')}
				>
					<SettingsPanel>
						{AGENT_TOOL_PROFILE_IDS.map((profileId) => (
							<SettingsRow
								key={profileId}
								icon={Bot}
								title={t(`settings.permissions.agents.${profileId}`)}
								description={
									grants[profileId].length === 0
										? t('settings.permissions.noGrants')
										: t('settings.permissions.grants', {
												tools: grants[profileId]
													.map(({ tool, expiresAt, workspace }) =>
														[
															tool.kind === 'builtin'
																? toolName(tool.id)
																: `${tool.serverId}: ${tool.toolName}`,
															...(expiresAt
																? [
																		`(${t('settings.permissions.until', {
																			time: new Date(expiresAt).toLocaleTimeString(),
																		})})`,
																	]
																: []),
															...(workspace
																? [`(${t('settings.permissions.workspaceOnly')})`]
																: []),
														].join(' ')
													)
													.join(', '),
											})
								}
								actions={
									<Button
										type="button"
										variant="outline"
										size="sm"
										onClick={() => revoke(profileId)}
										disabled={revoking || grants[profileId].length === 0}
									>
										{t('settings.permissions.revokeAll')}
									</Button>
								}
							/>
						))}
					</SettingsPanel>
				</SettingsSection>
			)}
			{grants && (
				<SettingsSection
					title={t('settings.permissions.usesTitle')}
					description={t('settings.permissions.usesDescription')}
				>
					<SettingsPanel>
						{uses.length === 0 && (
							<SettingsEmptyState icon={History} title={t('settings.permissions.usesEmpty')} />
						)}
						{uses.map((use, index) => (
							<SettingsRow
								key={`${use.time}:${index}`}
								title={[toolName(use.tool), ...(use.action ? [use.action] : [])].join(
									' · '
								)}
								description={
									<>
										{[
											t(`settings.permissions.agents.${use.principal}`),
											...(use.child ? [t('settings.permissions.subagent')] : []),
											t(`settings.permissions.scopes.${use.scope}`),
											new Date(use.time).toLocaleString(),
										].join(' · ')}
										{use.resource.length > 0 && (
											<span className="block break-all font-mono text-xs">
												{use.resource.join(', ')}
											</span>
										)}
									</>
								}
								actions={
									<Badge
										variant={
											use.decision === 'deny' || use.decision === 'reject'
												? 'destructive'
												: 'secondary'
										}
									>
										{t(`settings.permissions.decisions.${use.decision}`)}
									</Badge>
								}
							/>
						))}
					</SettingsPanel>
				</SettingsSection>
			)}
		</>
	);
};

export default Agents;
