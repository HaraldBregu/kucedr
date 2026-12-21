import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkspaceReader } from '@shared/app_types';
import { Model } from '@/pages/home/Model';
import { MediaModel } from '@/pages/workspace/MediaModel';
import { Option } from '@/pages/workspace/Option';
import { ReaderOption } from '@/pages/workspace/Reader';
import { Switch } from '@/components/ui/switch';
import { SettingsPageHeader, SettingsPageShell, SettingsPanel, SettingsRow } from '../../components';

export default function EditorPage(): React.JSX.Element {
	const { t } = useTranslation();
	const [wide, setWide] = useState(false);
	const [reader, setReader] = useState<WorkspaceReader | null>(null);
	const [loaded, setLoaded] = useState(false);
	const [imageSelection, setImageSelection] = useState({ providerId: '', modelId: '' });
	const [voiceSelection, setVoiceSelection] = useState({ providerId: '', modelId: '' });
	useEffect(() => {
		void Promise.all([window.app.getWorkspaceWideContent(), window.app.getWorkspaceReader()]).then(([nextWide, nextReader]) => {
			setWide(nextWide);
			setReader(nextReader);
			setLoaded(true);
		});
	}, []);
	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.editor.title')} description={t('settings.editor.description')} />
			<SettingsPanel>
				<SettingsRow title={t('settings.editor.wide')} description={t('settings.editor.wideDescription')} actionClassName="w-auto justify-end" actions={<Switch aria-label={t('settings.editor.wide')} disabled={!loaded} checked={wide} onCheckedChange={(next) => { setWide(next); void window.app.setWorkspaceWideContent(next); }} />} />
				{reader ? (['theme', 'font', 'headingFont', 'size'] as const).map((name) => {
					const key = name === 'size' ? 'textSize' : name;
					return <SettingsRow key={name} title={t(`settings.editor.${key}`)} description={t(`settings.editor.${key}Description`)} actionClassName="w-auto justify-end" actions={<ReaderOption name={name} value={reader} onChange={(next) => { setReader(next); void window.app.setWorkspaceReader(next); }} />} />;
				}) : null}
			</SettingsPanel>
			<SettingsPanel>
				<SettingsRow title={t('settings.editor.model')} description={t('settings.editor.modelDescription')} actionClassName="w-auto justify-end" actions={<Model workspace />} />
			</SettingsPanel>
			<SettingsPanel>
				<SettingsRow title={t('settings.editor.imageModel')} description={t('settings.editor.imageModelDescription')} actionClassName="w-auto justify-end" actions={<MediaModel kind="image" onSelectionChange={setImageSelection} />} />
				<SettingsRow title={t('settings.editor.aspectRatio')} description={t('settings.editor.aspectRatioDescription')} actionClassName="w-auto justify-end" actions={<Option capability="text-to-image" names={['aspect_ratio', 'size']} label={t('settings.editor.aspectRatio')} {...imageSelection} />} />
			</SettingsPanel>
			<SettingsPanel>
				<SettingsRow title={t('settings.editor.voiceModel')} description={t('settings.editor.voiceModelDescription')} actionClassName="w-auto justify-end" actions={<MediaModel kind="voice" onSelectionChange={setVoiceSelection} />} />
				<SettingsRow title={t('settings.editor.voice')} description={t('settings.editor.voiceDescription')} actionClassName="w-auto justify-end" actions={<Option capability="text-to-speech" names={['voice', 'voice_id']} label={t('settings.editor.voice')} {...voiceSelection} />} />
			</SettingsPanel>
		</SettingsPageShell>
	);
}
