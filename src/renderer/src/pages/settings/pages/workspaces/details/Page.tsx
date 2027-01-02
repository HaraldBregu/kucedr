import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Check, Folders } from '@kucedr/icons';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { initials } from '@/spaces/initials';
import { presets } from '@/spaces/presets';
import { shapes } from '@/spaces/shapes';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BROWSER_ROUTES, type BrowserRoute } from '@shared/browser';
import { useSpaces } from '@/spaces/context';
import { Excluded } from '@/spaces/Excluded';
import { moveDrafts } from '@/spaces/drafts';
import { DEFAULT_WORKSPACE, WORKSPACE_NAME_MAX, WORKSPACE_SHAPES, type WorkspaceContents, type WorkspaceShape } from '@shared/workspaces_types';
import type { CaseInfo } from '@shared/case';
import {
	SettingsEmptyState,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
	SettingsSection,
	SettingsValue,
} from '../../../components';
import { Delete } from './Delete';

const WorkspaceDetailsPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { workspaceId = '' } = useParams<{ workspaceId: string }>();
	const { current, workspaces, select } = useSpaces();
	const [deleting, setDeleting] = useState(false);
	const workspace = workspaces.find((item) => item.id === workspaceId);
	const [name, setName] = useState('');
	const [contents, setContents] = useState<WorkspaceContents>();
	const [error, setError] = useState('');
	const [caseInfo, setCaseInfo] = useState<CaseInfo>();
	const [caseNotice, setCaseNotice] = useState<{ text: string; failed?: boolean }>();
	const [stampService, setStampService] = useState('');

	useEffect(() => setName(workspace?.name ?? ''), [workspace?.name]);
	useEffect(() => {
		if (workspace?.sealed) void window.workspaces.caseInfo(workspaceId).then(setCaseInfo, () => setCaseInfo(undefined));
		else setCaseInfo(undefined);
	}, [workspaceId, workspace?.sealed, workspaces]);
	useEffect(() => {
		if (workspace?.sealed) void window.workspaces.caseTimestampService(workspaceId).then(setStampService, () => undefined);
	}, [workspaceId, workspace?.sealed]);
	useEffect(() => {
		void window.workspaces.contents(workspaceId).then(setContents, () => setContents(undefined));
	}, [workspaceId, workspaces]);

	if (!workspace) {
		return (
			<SettingsPageShell>
				<SettingsEmptyState icon={Folders} title={t('settings.workspaces.notFound')} />
			</SettingsPageShell>
		);
	}

	const personal = workspace.id === DEFAULT_WORKSPACE;
	const excluded = workspace.excluded ?? [];
	const exportCase = (): void =>
		void window.workspaces.caseExport(workspace.id).then(
			(folder) => folder && setCaseNotice({ text: t('settings.workspaces.caseExported', { folder }) }),
			(reason: unknown) => setCaseNotice({ text: String(reason instanceof Error ? reason.message : reason), failed: true })
		);
	const title = personal ? t('spaces.personal') : workspace.name;
	const ground = presets[workspace.preset ?? 0];
	const shape = workspace.shape ?? 'circle';
	const routeLabel = (route: BrowserRoute): string =>
		route === 'direct' ? t('settings.workspaces.routeDirect') : t(`browserPane.routes.${route}.label`);
	const attempt = (action: Promise<unknown>): Promise<boolean> => {
		setError('');
		return action.then(
			() => true,
			(reason: unknown) => {
				setError(reason instanceof Error ? reason.message : String(reason));
				return false;
			}
		);
	};
	const remove = (deleteChats: boolean): void => {
		setDeleting(false);
		void attempt(
			window.workspaces.contents(workspace.id).then(async ({ chats }) => {
				// The unsent messages of the chats that move to Personal go first: every window forgets the rest once the workspace is gone.
				const moved = deleteChats ? [] : chats.map((chat) => chat.id);
				moveDrafts(moved, workspace.id, DEFAULT_WORKSPACE);
				const left = await window.workspaces.remove(workspace.id, deleteChats).catch((reason: unknown) => {
					moveDrafts(moved, DEFAULT_WORKSPACE, workspace.id);
					throw reason;
				});
				navigate('/settings/workspaces', { state: { left } });
			})
		);
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={title}
				description={personal ? t('settings.workspaces.personalDescription') : undefined}
				iconPosition="top"
				iconNode={
					shape === 'none' ? undefined : (
						<Avatar className={`size-14 ${shapes[shape]} ${ground}`}>
							{workspace.image && <AvatarImage src={workspace.image} alt="" className="object-cover" />}
							<AvatarFallback className={`${shapes[shape]} text-xl font-medium text-white ${ground}`}>{initials(title)}</AvatarFallback>
						</Avatar>
					)
				}
			/>
			{error && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{error}
				</SettingsNotice>
			)}
			{workspace.missing && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{t('spaces.missing')}
				</SettingsNotice>
			)}

			<SettingsSection title={t('settings.workspaces.profile')}>
				<SettingsPanel>
					{!personal && (
						<SettingsRow title={t('spaces.name')}>
							<form
								className="flex items-center gap-1.5"
								onSubmit={(event) => {
									event.preventDefault();
									void attempt(window.workspaces.rename(workspace.id, name));
								}}
							>
								<Input
									value={name}
									maxLength={WORKSPACE_NAME_MAX}
									aria-label={t('spaces.name')}
									className="h-8 w-56"
									onChange={(event) => setName(event.target.value)}
								/>
								<Button type="submit" size="sm" disabled={!name.trim() || name.trim() === workspace.name}>
									{t('common.save')}
								</Button>
							</form>
						</SettingsRow>
					)}
					<SettingsRow title={t('settings.workspaces.picture')} description={t('settings.workspaces.pictureDescription')}>
						<Button type="button" variant="outline" size="sm" onClick={() => void attempt(window.workspaces.pickImage(workspace.id))}>
							{t('spaces.picture')}
						</Button>
						{workspace.image && (
							<Button type="button" variant="outline" size="sm" onClick={() => void attempt(window.workspaces.removeImage(workspace.id))}>
								{t('spaces.removePicture')}
							</Button>
						)}
					</SettingsRow>
					<SettingsRow title={t('settings.workspaces.preset')} description={t('settings.workspaces.presetDescription')}>
						<ToggleGroup
							type="single"
							value={workspace.image ? '' : String(workspace.preset ?? 0)}
							aria-label={t('settings.workspaces.preset')}
							className="grid grid-cols-5 gap-2.5"
							onValueChange={(value) => {
								if (value) void attempt(window.workspaces.setPreset(workspace.id, Number(value)));
							}}
						>
							{presets.map((preset, index) => (
								<ToggleGroupItem
									key={preset}
									value={String(index)}
									aria-label={t('settings.workspaces.presetNumber', { number: index + 1 })}
									className={`size-8 min-w-0 rounded-full p-0 text-white ring-offset-card hover:text-white data-[pressed]:text-white data-[pressed]:ring-2 data-[pressed]:ring-ring data-[pressed]:ring-offset-2 ${preset}`}
								>
									{!workspace.image && (workspace.preset ?? 0) === index && <Check />}
								</ToggleGroupItem>
							))}
						</ToggleGroup>
					</SettingsRow>
					<SettingsRow
						title={t('settings.workspaces.shape')}
						description={t('settings.workspaces.shapeDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Select
								value={shape}
								onValueChange={(value) => {
									if (value) void attempt(window.workspaces.setShape(workspace.id, value as WorkspaceShape));
								}}
							>
								<SelectTrigger size="sm" className="w-36 text-xs [&_svg]:size-3" aria-label={t('settings.workspaces.shape')}>
									<SelectValue>{t(`settings.workspaces.shapes.${shape}`)}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{WORKSPACE_SHAPES.map((item) => (
										<SelectItem key={item} value={item}>
											{t(`settings.workspaces.shapes.${item}`)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						}
					/>
					</SettingsPanel>
				</SettingsSection>

			<SettingsSection title={t('settings.workspaces.folder')}>
				<SettingsPanel>
					<SettingsRow title={t('settings.workspaces.folder')} description={<span className="break-all">{workspace.folder}</span>}>
						{!workspace.missing && (
							<Button type="button" variant="outline" size="sm" onClick={() => void attempt(window.workspaces.reveal(workspace.id))}>
								{t('settings.workspaces.reveal')}
							</Button>
						)}
						{!personal && (
							<Button type="button" variant="outline" size="sm" onClick={() => void attempt(window.workspaces.locate(workspace.id))}>
								{t('spaces.locate')}
							</Button>
						)}
					</SettingsRow>
				</SettingsPanel>
				{!personal && (
					<Excluded
						folders={excluded}
						onPick={() =>
							void attempt(
								window.workspaces
									.pickExcluded(workspace.id)
									.then((picked) => (picked.length ? window.workspaces.setExcluded(workspace.id, [...excluded, ...picked]) : undefined))
							)
						}
						onRemove={(removed) =>
							void attempt(window.workspaces.setExcluded(workspace.id, excluded.filter((folder) => folder !== removed)))
						}
					/>
				)}
			</SettingsSection>

			{!personal ? (
				<SettingsSection title={t('settings.workspaces.case')}>
					<SettingsPanel>
						<SettingsRow
							title={t('settings.workspaces.sealed')}
							description={t('settings.workspaces.sealedDescription')}
							actionClassName="w-auto justify-end"
							actions={
								<Switch
									checked={workspace.sealed === true}
									aria-label={t('settings.workspaces.sealed')}
									onCheckedChange={(checked) => void attempt(window.workspaces.setSealed(workspace.id, checked))}
								/>
							}
						/>
						{caseInfo ? (
							<SettingsRow
								title={t('settings.workspaces.caseLog')}
								description={
									caseInfo.log.ok
										? t('settings.workspaces.caseLogOk', { count: caseInfo.log.entries })
										: t('settings.workspaces.caseLogBroken', { entry: caseInfo.log.brokenAt })
								}
								actionClassName="w-auto justify-end gap-2"
								actions={
									<Button type="button" variant="outline" size="sm" onClick={exportCase}>
										{t('settings.workspaces.caseExport')}
									</Button>
								}
							/>
						) : null}
						{caseInfo ? (
							<SettingsRow
								title={t('settings.workspaces.timestamps')}
								description={t('settings.workspaces.timestampsDescription')}
								actionClassName="w-full justify-end gap-2 sm:w-auto"
								actions={
									<>
										<Input
											className="h-8 w-56 text-xs"
											aria-label={t('settings.workspaces.timestampService')}
											placeholder="https://"
											value={stampService}
											onChange={(event) => setStampService(event.target.value)}
											onBlur={() => void attempt(window.workspaces.caseTimestampServiceSet(workspace.id, stampService))}
										/>
										<Button
											type="button"
											variant="outline"
											size="sm"
											disabled={!stampService || caseInfo.log.entries === 0}
											onClick={() =>
												void window.workspaces
													.caseTimestampServiceSet(workspace.id, stampService)
													.then(() => window.workspaces.caseTimestamp(workspace.id))
													.then(
														(result) => setCaseNotice({ text: t('settings.workspaces.timestamped', { digest: result.digest.slice(0, 16) }) }),
														(reason: unknown) => setCaseNotice({ text: String(reason instanceof Error ? reason.message : reason), failed: true })
													)
											}
										>
											{t('settings.workspaces.timestampNow')}
										</Button>
									</>
								}
							/>
						) : null}
					</SettingsPanel>
					{caseNotice ? (
						<SettingsNotice variant={caseNotice.failed ? 'destructive' : 'default'}>{caseNotice.text}</SettingsNotice>
					) : null}
					{caseInfo ? (
						<SettingsPanel>
							{caseInfo.captures.length === 0 ? (
								<SettingsRow title={t('settings.workspaces.capturesEmpty')} />
							) : (
								caseInfo.captures.map((capture) => (
									<SettingsRow
										key={capture.file}
										title={<span className="block truncate">{capture.title || capture.url}</span>}
										description={
											<span className="block truncate">
												{[new Date(capture.time).toLocaleString(), capture.kind, capture.route, capture.url, `SHA-256 ${capture.sha256.slice(0, 16)}…`].join(' · ')}
											</span>
										}
										actionClassName="w-auto justify-end"
										actions={
											<Button type="button" variant="ghost" size="sm" onClick={() => void attempt(window.workspaces.caseOpen(workspace.id, capture.file))}>
												{t('settings.workspaces.captureOpen')}
											</Button>
										}
									/>
								))
							)}
						</SettingsPanel>
					) : null}
				</SettingsSection>
			) : null}

			<SettingsSection title={t('settings.workspaces.browser')}>
				<SettingsPanel>
					<SettingsRow
						title={t('settings.workspaces.route')}
						description={t('settings.workspaces.routeDescription')}
						actionClassName="w-auto justify-end"
						actions={
							<Select
								value={workspace.route}
								onValueChange={(value) => {
									if (value) void attempt(window.workspaces.setRoute(workspace.id, value as BrowserRoute));
								}}
							>
								<SelectTrigger size="sm" className="w-32 text-xs [&_svg]:size-3" aria-label={t('settings.workspaces.route')}>
									<SelectValue>{routeLabel(workspace.route)}</SelectValue>
								</SelectTrigger>
								<SelectContent>
									{BROWSER_ROUTES.map((route) => (
										<SelectItem key={route} value={route}>
											{routeLabel(route)}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						}
					/>
				</SettingsPanel>
			</SettingsSection>

			<SettingsSection title={t('settings.workspaces.data')}>
				<SettingsPanel>
					<SettingsRow title={t('settings.workspaces.chats')}>
						<SettingsValue>{contents?.chats.length ?? '—'}</SettingsValue>
					</SettingsRow>
					<SettingsRow title={t('settings.workspaces.running')}>
						<SettingsValue>{workspace.running ?? 0}</SettingsValue>
					</SettingsRow>
					<SettingsRow title={t('settings.workspaces.waiting')}>
						<SettingsValue>{workspace.waiting ?? 0}</SettingsValue>
					</SettingsRow>
					{!workspace.sealed && (
						<SettingsRow title={t('settings.workspaces.shared')} description={t('settings.workspaces.sharedDescription')} />
					)}
					<SettingsRow title={t('settings.workspaces.id')}>
						<SettingsValue mono>{workspace.id}</SettingsValue>
					</SettingsRow>
				</SettingsPanel>
			</SettingsSection>

			<SettingsSection title={t('settings.workspaces.window')}>
				<SettingsPanel>
					<SettingsRow
						title={workspace.id === current ? t('settings.workspaces.current') : t('settings.workspaces.switch')}
						description={t('settings.workspaces.switchDescription')}
					>
						{workspace.id !== current && (
							<Button type="button" variant="outline" size="sm" disabled={workspace.missing} onClick={() => void attempt(select(workspace.id))}>
								{t('settings.workspaces.switch')}
							</Button>
						)}
						<Button type="button" variant="outline" size="sm" disabled={workspace.missing} onClick={() => void attempt(window.workspaces.openWindow(workspace.id))}>
							{t('spaces.openWindow')}
						</Button>
					</SettingsRow>
				</SettingsPanel>
			</SettingsSection>

			{!personal && (
				<SettingsSection title={t('settings.workspaces.danger')}>
					<SettingsPanel>
						<SettingsRow title={t('settings.workspaces.delete')} description={t('settings.workspaces.deleteHint')}>
							<Button type="button" variant="destructive" size="sm" disabled={!contents} onClick={() => setDeleting(true)}>
								{t('common.delete')}
							</Button>
						</SettingsRow>
					</SettingsPanel>
				</SettingsSection>
			)}
			{deleting && contents && (
				<Delete name={title} contents={contents} sealed={workspace.sealed === true} onExport={exportCase} onClose={() => setDeleting(false)} onConfirm={remove} />
			)}
		</SettingsPageShell>
	);
};

export default WorkspaceDetailsPage;
