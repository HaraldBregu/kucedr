import { AudioLines } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { DEFAULT_CHAT_SESSION_ID, useChatSession } from '@/contexts/chat-session';
import { ensureAppMicrophoneAccess } from '@/pages/home/hooks/audio';

export function Talk({ disabled }: { readonly disabled?: boolean }): React.JSX.Element {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const { sessionId, setSessionId } = useChatSession();
	const [voiceError, setVoiceError] = useState<string | null>(null);
	const label = voiceError ?? t('settings.tabs.voice');

	return (
		<Tooltip>
			<TooltipTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-8 rounded-full text-foreground"
						disabled={disabled}
						aria-label={t('settings.tabs.voice')}
						onClick={() => {
							setVoiceError(null);
							void ensureAppMicrophoneAccess()
								.then(() => {
									const id = sessionId === DEFAULT_CHAT_SESSION_ID ? crypto.randomUUID() : sessionId;
									setSessionId(id);
									navigate('/home', { state: { voice: id } });
								})
								.catch((error: unknown) => {
									setVoiceError(
										error instanceof Error && error.message.trim()
										? error.message
										: 'Voice could not be opened.'
									);
								});
						}}
					>
						<AudioLines className="size-4" strokeWidth={1.8} />
					</Button>
				}
			/>
			<TooltipContent>{label}</TooltipContent>
		</Tooltip>
	);
}
