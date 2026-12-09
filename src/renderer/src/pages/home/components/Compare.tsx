import { useTranslation } from 'react-i18next';
import type { CodingActivitySession } from '@shared/coding_types';
import { Final } from './Final';
import { codingUsage } from './usage';

export function Compare({ sessions }: { readonly sessions: readonly [CodingActivitySession, CodingActivitySession] }): React.JSX.Element {
	const { t, i18n } = useTranslation();
	return (
		<div className="flex shrink-0 flex-col gap-2 px-4 py-3">
			<p className="line-clamp-2 text-sm break-words">{sessions[0].task}</p>
			<div className="grid grid-cols-2 gap-3">
				{sessions.map((session) => (
					<div key={session.id} className="flex min-w-0 flex-col gap-1.5">
						<p className="text-xs text-muted-foreground">
							{[session.harness, t(`activity.status.${session.status}`), codingUsage(session, t, i18n.language)].filter(Boolean).join(' · ')}
						</p>
						<Final session={session} />
					</div>
				))}
			</div>
		</div>
	);
}
