'use client';

import * as React from 'react';
import { StickToBottom, useStickToBottomContext } from 'use-stick-to-bottom';

import { cn } from '@/lib/utils';

export type ChatContainerRootProps = {
	children: React.ReactNode;
	className?: string;
	contextRef?: React.ComponentProps<typeof StickToBottom>['contextRef'];
} & React.HTMLAttributes<HTMLDivElement>;

// On a scaled display a position lands on a whole pixel of the screen, which can be just short of the end; that counts as there,
// or the list would go on scrolling for ever.
const end: React.ComponentProps<typeof StickToBottom>['targetScrollTop'] = (
	target,
	{ scrollElement }
) => (target - scrollElement.scrollTop < 1 ? scrollElement.scrollTop : target);

function ChatContainerRoot({ children, className, ...props }: ChatContainerRootProps) {
	return (
		<StickToBottom
			className={cn('relative flex-1 overflow-y-auto', className)}
			resize="instant"
			initial="instant"
			targetScrollTop={end}
			role="log"
			aria-live="off"
			{...props}
		>
			{children}
		</StickToBottom>
	);
}

export type ChatContainerContentProps = {
	children: React.ReactNode;
	className?: string;
	scrollClassName?: string;
} & React.HTMLAttributes<HTMLDivElement>;

function ChatContainerContent({ children, className, ...props }: ChatContainerContentProps) {
	const { contentRef, state } = useStickToBottomContext();
	React.useLayoutEffect(() => {
		if (!contentRef.current) return;
		const observer = new ResizeObserver(() => {
			if (state.isAtBottom && document.getSelection()?.type !== 'Range')
				state.scrollTop = state.calculatedTargetScrollTop;
		});
		observer.observe(contentRef.current);
		return () => observer.disconnect();
	}, [contentRef, state]);

	return (
		<StickToBottom.Content className={cn('flex w-full flex-col', className)} {...props}>
			{children}
		</StickToBottom.Content>
	);
}

export type ChatContainerScrollAnchorProps = {
	className?: string;
	ref?: React.RefObject<HTMLDivElement>;
};

function ChatContainerScrollAnchor({ className, ref }: ChatContainerScrollAnchorProps) {
	return (
		<div
			ref={ref}
			className={cn('h-px w-full shrink-0 scroll-mt-4', className)}
			aria-hidden="true"
		/>
	);
}

export { ChatContainerRoot, ChatContainerContent, ChatContainerScrollAnchor };
