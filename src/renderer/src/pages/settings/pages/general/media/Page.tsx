import React from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate, useParams } from 'react-router-dom';
import { Play, RotateCcw, Square } from '@kucedr/icons';
import { AudioPlayer } from '@/components/audio-player';
import { Button } from '@/components/ui/button';
import {
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsSection,
} from '../../../components';
import { SystemAccess } from '../../../components/access';
import { SYSTEM_GRANTS } from '../../../components/grants';
import { getSystemMedia, type SystemMedia } from './media';
import { useMediaRecorderTest } from './recorder';
import { MicrophoneInput } from './Input';

function formatElapsed(seconds: number): string {
	const minutes = Math.floor(seconds / 60);
	return `${minutes}:${(seconds % 60).toString().padStart(2, '0')}`;
}

function MediaDetail({ media }: { readonly media: SystemMedia }): React.JSX.Element {
	const { t } = useTranslation();
	const {
		state: recorderState,
		error: recorderError,
		audioUnavailable,
		recordedUrl,
		elapsedSeconds,
		videoRef,
		start,
		stop,
		reset,
	} = useMediaRecorderTest(media);

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t(media.titleKey)} description={t(media.descriptionKey)} />

			{media.id === 'microphone' && (
				<MicrophoneInput
					refreshKey={recorderState}
					disabled={recorderState === 'starting' || recorderState === 'recording'}
				/>
			)}

			{SYSTEM_GRANTS.some((grant) => grant.id === media.id) && (
				<SettingsSection title={t('settings.access.title')}>
					<SystemAccess ids={[media.id]} />
				</SettingsSection>
			)}

			<SettingsSection
				title={t('settings.system.media.test.title')}
				description={t('settings.system.media.test.description')}
			>
				<SettingsPanel>
					<div className="flex flex-col gap-3 p-4">
						{recorderError && (
							<SettingsNotice variant="destructive">{recorderError}</SettingsNotice>
						)}
						{media.source === 'display' && audioUnavailable && (
							<SettingsNotice>
								{t('settings.system.media.screen.microphoneUnavailable')}
							</SettingsNotice>
						)}

						{media.video && recorderState !== 'recorded' && (
							<video
								ref={videoRef}
								muted
								playsInline
								className="aspect-video w-full rounded-md bg-black/80"
							/>
						)}

						{!media.video && (
							<div className="flex h-24 items-center justify-center rounded-md border border-border/60 bg-muted/30 text-xs text-muted-foreground">
								{recorderState === 'recording'
									? t('settings.system.media.test.recording', {
											time: formatElapsed(elapsedSeconds),
										})
									: t('settings.system.media.test.audioIdle')}
							</div>
						)}

						<div className="flex flex-wrap items-center gap-2">
							{recorderState !== 'recording' ? (
								<Button
									size="xs"
									disabled={recorderState === 'starting'}
									onClick={() => void start()}
								>
									<Play className="size-3" />
									{t('settings.system.media.test.start')}
								</Button>
							) : (
								<Button size="xs" variant="destructive" onClick={stop}>
									<Square className="size-3" />
									{t('settings.system.media.test.stop')}
									{media.video ? ` · ${formatElapsed(elapsedSeconds)}` : ''}
								</Button>
							)}
							{recorderState === 'recorded' && (
								<Button size="xs" variant="outline" onClick={reset}>
									<RotateCcw className="size-3" />
									{t('settings.system.media.test.retry')}
								</Button>
							)}
						</div>

						{recorderState === 'recorded' && recordedUrl && (
							<div className="flex flex-col gap-1.5">
								<p className="text-xs font-medium text-muted-foreground">
									{t('settings.system.media.test.result')}
								</p>
								{media.video ? (
									<video
										src={recordedUrl}
										controls
										playsInline
										className="aspect-video w-full rounded-md bg-black/80"
									/>
								) : (
									<AudioPlayer src={recordedUrl} />
								)}
							</div>
						)}
					</div>
				</SettingsPanel>
			</SettingsSection>
		</SettingsPageShell>
	);
}

const SystemMediaDetailPage: React.FC = () => {
	const { mediaId } = useParams<{ mediaId: string }>();
	const media = getSystemMedia(mediaId);
	if (!media) return <Navigate to="/settings/general" replace />;
	return <MediaDetail key={media.id} media={media} />;
};

export default SystemMediaDetailPage;
