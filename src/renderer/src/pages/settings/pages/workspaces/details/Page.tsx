import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, Check, Folders } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { presets } from '@/spaces/presets';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BROWSER_ROUTES, type BrowserRoute } from '@shared/browser';
import { useSpaces } from '@/spaces/context';
import { DEFAULT_WORKSPACE, type WorkspaceContents } from '@shared/workspaces_types';
import type { BundleCheck, CaseInfo, CaseServices } from '@shared/case';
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
import { Specialist } from './Specialist';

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
	const [services, setServices] = useState<CaseServices>();
	const [serviceDraft, setServiceDraft] = useState({ screening: 'opensanctions', scanning: 'urlscan', screeningKey: '', scanningKey: '' });

	useEffect(() => setName(workspace?.name ?? ''), [workspace?.name]);
	useEffect(() => {
		if (workspace?.sealed) {
			void window.workspaces.caseInfo(workspaceId).then(setCaseInfo, () => setCaseInfo(undefined));
			void window.workspaces.caseTimestampService(workspaceId).then(setStampService, () => undefined);
			void window.workspaces.caseServices(workspaceId).then((saved) => {
				setServices(saved);
				setServiceDraft((draft) => ({
					...draft,
					screening: saved.screening ?? draft.screening,
					scanning: saved.scanning ?? draft.scanning,
				}));
			}, () => undefined);
		} else setCaseInfo(undefined);
	}, [workspaceId, workspace?.sealed, workspaces]);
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
	const exportCase = (): void =>
		void window.workspaces.caseExport(workspace.id).then(
			(folder) => folder && setCaseNotice({ text: t('settings.workspaces.caseExported', { folder }) }),
			(reason: unknown) => setCaseNotice({ text: String(reason instanceof Error ? reason.message : reason), failed: true })
		);
	const title = personal ? t('spaces.personal') : workspace.name;
	const ground = presets[workspace.preset ?? 0];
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
		void attempt(window.workspaces.remove(workspace.id, deleteChats)).then((removed) => {
			if (removed) void navigate('/settings/workspaces');
		});
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={title}
				description={personal ? t('settings.workspaces.personalDescription') : undefined}
				iconPosition="top"
				iconNode={
					<Avatar className={`size-14 rounded-full ${ground}`}>
						{workspace.image && <AvatarImage src={workspace.image} alt="" className="object-cover" />}
						<AvatarFallback className={`rounded-full text-xl font-medium text-white ${ground}`}>{title.slice(0, 1).toUpperCase()}</AvatarFallback>
					</Avatar>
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

			{!personal && (
				<SettingsSection title={t('settings.workspaces.profile')}>
					<SettingsPanel>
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
									maxLength={64}
									aria-label={t('spaces.name')}
									className="h-8 w-56"
									onChange={(event) => setName(event.target.value)}
								/>
								<Button type="submit" size="sm" disabled={!name.trim() || name.trim() === workspace.name}>
									{t('common.save')}
								</Button>
							</form>
						</SettingsRow>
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
					</SettingsPanel>
				</SettingsSection>
			)}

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
									<>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={exportCase}
										>
											{t('settings.workspaces.caseExport')}
										</Button>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() =>
												void window.workspaces.caseCheck().then((result: BundleCheck | null) => {
													if (!result) return;
													setCaseNotice({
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
												}, (reason: unknown) => setCaseNotice({ text: String(reason instanceof Error ? reason.message : reason), failed: true }))
											}
										>
											{t('settings.workspaces.caseCheck')}
										</Button>
									</>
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
						{caseInfo ? (
							<SettingsRow
								title={t('settings.workspaces.screening')}
								description={
									services?.screening
										? t('settings.workspaces.serviceOn', { service: services.screening })
										: t('settings.workspaces.screeningDescription')
								}
								actionClassName="w-full justify-end gap-2 sm:w-auto"
								actions={
									<>
										<Select
											value={serviceDraft.screening}
											onValueChange={(value) => value && setServiceDraft((draft) => ({ ...draft, screening: value }))}
										>
											<SelectTrigger size="sm" className="w-32 text-xs" aria-label={t('settings.workspaces.screening')}>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
													<SelectItem value="opensanctions">OpenSanctions</SelectItem>
											</SelectContent>
										</Select>
										<Input
											type="password"
											className="h-8 w-40 text-xs"
											aria-label={t('settings.workspaces.serviceKey')}
											placeholder={t('settings.workspaces.serviceKey')}
											value={serviceDraft.screeningKey}
											onChange={(event) => setServiceDraft((draft) => ({ ...draft, screeningKey: event.target.value }))}
										/>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() =>
												void attempt(
													window.workspaces
														.caseServiceSet(workspace.id, 'screening', serviceDraft.screening, serviceDraft.screeningKey)
														.then(() => window.workspaces.caseServices(workspace.id))
														.then((next) => {
															setServices(next);
															setServiceDraft((draft) => ({ ...draft, screeningKey: '' }));
														})
												)
											}
										>
											{t(serviceDraft.screeningKey ? 'settings.workspaces.serviceSave' : 'settings.workspaces.serviceRemove')}
										</Button>
									</>
								}
							/>
						) : null}
						{caseInfo ? (
							<SettingsRow
								title={t('settings.workspaces.scanning')}
								description={
									services?.scanning
										? t('settings.workspaces.serviceOn', { service: services.scanning })
										: t('settings.workspaces.scanningDescription')
								}
								actionClassName="w-full justify-end gap-2 sm:w-auto"
								actions={
									<>
										<Select
											value={serviceDraft.scanning}
											onValueChange={(value) => value && setServiceDraft((draft) => ({ ...draft, scanning: value }))}
										>
											<SelectTrigger size="sm" className="w-32 text-xs" aria-label={t('settings.workspaces.scanning')}>
												<SelectValue />
											</SelectTrigger>
											<SelectContent>
													<SelectItem value="urlscan">urlscan.io</SelectItem>
													<SelectItem value="virustotal">VirusTotal</SelectItem>
											</SelectContent>
										</Select>
										<Input
											type="password"
											className="h-8 w-40 text-xs"
											aria-label={t('settings.workspaces.serviceKey')}
											placeholder={t('settings.workspaces.serviceKey')}
											value={serviceDraft.scanningKey}
											onChange={(event) => setServiceDraft((draft) => ({ ...draft, scanningKey: event.target.value }))}
										/>
										<Button
											type="button"
											variant="outline"
											size="sm"
											onClick={() =>
												void attempt(
													window.workspaces
														.caseServiceSet(workspace.id, 'scanning', serviceDraft.scanning, serviceDraft.scanningKey)
														.then(() => window.workspaces.caseServices(workspace.id))
														.then((next) => {
															setServices(next);
															setServiceDraft((draft) => ({ ...draft, scanningKey: '' }));
														})
												)
											}
										>
											{t(serviceDraft.scanningKey ? 'settings.workspaces.serviceSave' : 'settings.workspaces.serviceRemove')}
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

			<Specialist workspaceId={workspace.id} />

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
