import { ChevronRight, History, Radio, Wrench } from '@kucedr/icons';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import {
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsRow,
} from '../../components';
import VoiceConfiguration from '../assistant/voice';

export default function VoicePage(): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.tabs.voice')}
				description={t('settings.modelServices.realtimeConversationDescription')}
			/>

			<SettingsPanel>
				<VoiceConfiguration
					icon={Radio}
					showSelectedModel
					buttonDropdown
					onOpen={() => navigate('/settings/voice/model')}
				/>
			</SettingsPanel>

			<SettingsPanel>
				<Link to="/settings/voice/tools" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.tools')}
						description={t('settings.modelServices.toolsDescription')}
						media={<Wrench className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
			</SettingsPanel>

			<SettingsPanel>
				<Link to="/settings/voice/history" className="block hover:bg-muted/40">
					<SettingsRow
						title={t('settings.modelServices.voiceHistoryTitle')}
						description={t('settings.modelServices.voiceHistoryDescription')}
						media={<History className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />}
						className="grid-cols-[minmax(0,1fr)_auto] after:hidden"
						actionClassName="w-auto justify-end"
						actions={<ChevronRight className="size-4 text-muted-foreground" />}
					/>
				</Link>
			</SettingsPanel>
		</SettingsPageShell>
	);
}
