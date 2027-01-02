import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { AlertTriangle, Check, ChevronRight, FolderPlus } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { useSpaces } from '@/spaces/context';
import { Create } from '@/spaces/Create';
import type { LeftIndex } from '@shared/workspaces_types';
import { Space } from '../../../home/Space';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../components';

const WorkspacesPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { current, workspaces } = useSpaces();
	const left = (useLocation().state as { left?: LeftIndex | null } | null)?.left;
	const [error, setError] = useState('');
	const [creating, setCreating] = useState<string>();
	const [checked, setChecked] = useState<{ text: string; failed: boolean }>();

	const check = (): void =>
		void window.workspaces.caseCheck().then(
			(result) => {
				if (!result) return;
				setChecked({
					text: result.ok
						? t('settings.workspaces.caseCheckOk', {
								files: result.files,
								entries: result.logEntries,
								stamped: result.stampedThrough
									? t('settings.workspaces.caseCheckStamped', { entry: result.stampedThrough })
									: t('settings.workspaces.caseCheckUnstamped'),
							})
						: [t('settings.workspaces.caseCheckFailed'), ...result.problems].join(' '),
					failed: !result.ok,
				});
			},
			(reason: unknown) => setChecked({ text: reason instanceof Error ? reason.message : String(reason), failed: true })
		);
	const create = (): void => {
		setError('');
		void window.workspaces.pick().then(
			(folder) => setCreating(folder ?? undefined),
			(reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason))
		);
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.workspaces.title')}
				description={t('settings.workspaces.description')}
				action={
					<Button type="button" variant="outline" size="sm" onClick={create}>
						<FolderPlus />
						{t('spaces.create')}
					</Button>
				}
			/>
			{creating && (
				<Create
					folder={creating}
					onClose={(created) => {
						setCreating(undefined);
						if (created) void navigate(`/settings/workspaces/${created.id}`);
					}}
				/>
			)}
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			{left && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{t('settings.workspaces.remoteLeft', { ...left })}
				</SettingsNotice>
			)}
			<SettingsPanel>
				{workspaces.map((workspace) => (
					<SettingsRow
						key={workspace.id}
						title={
							<span className="flex min-w-0 items-center gap-2">
								<Space workspace={workspace} />
							</span>
						}
						description={<span className="break-all">{workspace.folder}</span>}
						onClick={() => void navigate(`/settings/workspaces/${workspace.id}`)}
					>
						{workspace.id === current && (
							<span className="flex items-center gap-1 text-xs text-muted-foreground">
								<Check className="size-3" aria-hidden="true" />
								{t('settings.workspaces.current')}
							</span>
						)}
						<ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
					</SettingsRow>
				))}
			</SettingsPanel>
			<SettingsPanel>
				<SettingsRow title={t('settings.workspaces.bundle')} description={t('settings.workspaces.bundleDescription')}>
					<Button type="button" variant="outline" size="sm" onClick={check}>
						{t('settings.workspaces.caseCheck')}
					</Button>
				</SettingsRow>
			</SettingsPanel>
			{checked && <SettingsNotice variant={checked.failed ? 'destructive' : 'default'}>{checked.text}</SettingsNotice>}
		</SettingsPageShell>
	);
};

export default WorkspacesPage;
