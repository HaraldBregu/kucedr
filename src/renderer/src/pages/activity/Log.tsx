import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingSessionBlock } from '@shared/coding_types';

// The session's transcript, loaded again whenever `version` changes while it runs.
export function ActivityLog({
	sessionId,
	version,
}: {
	readonly sessionId: string;
	readonly version: string;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [blocks, setBlocks] = useState<readonly CodingSessionBlock[]>();
	const [error, setError] = useState('');
	useEffect(() => {
		void window.coder
			.activityLog(sessionId)
			.then((snapshot) => {
				setBlocks(snapshot.blocks);
				setError('');
			})
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	}, [sessionId, version]);

	return (
		<>
			{error ? <p className="text-sm text-destructive">{error}</p> : null}
			<ol className="grid gap-3 text-sm">
				{blocks?.map((block) => (
					<li key={block.id} className="min-w-0">
						{block.type === 'message' ? (
							<p className="whitespace-pre-wrap">
								<span className="font-medium">{block.role === 'user' ? t('activity.instruction') : t('activity.agent')}: </span>
								{block.content}
							</p>
						) : block.type === 'command' ? (
							<pre className="overflow-x-auto rounded-md bg-muted p-2 text-xs">
								{`$ ${block.command}\n${block.output}`}
							</pre>
						) : (
							<p className="text-muted-foreground">
								{block.toolName} · {block.status}
							</p>
						)}
					</li>
				))}
			</ol>
		</>
	);
}
