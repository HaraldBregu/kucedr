import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { CodingSessionBlock } from '@shared/coding_types';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

export function ActivityLog({
	sessionId,
	onClose,
}: {
	readonly sessionId: string;
	readonly onClose: () => void;
}): React.JSX.Element {
	const { t } = useTranslation();
	const [blocks, setBlocks] = useState<readonly CodingSessionBlock[]>();
	const [error, setError] = useState('');
	useEffect(() => {
		void window.coder
			.activityLog(sessionId)
			.then((snapshot) => setBlocks(snapshot.blocks))
			.catch((reason: unknown) => setError(reason instanceof Error ? reason.message : String(reason)));
	}, [sessionId]);

	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent className="max-h-[80vh] overflow-y-auto sm:max-w-2xl">
				<DialogHeader>
					<DialogTitle>{t('activity.log')}</DialogTitle>
				</DialogHeader>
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
			</DialogContent>
		</Dialog>
	);
}
