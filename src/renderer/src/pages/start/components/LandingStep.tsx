import React from 'react';

export function LandingStep(): React.JSX.Element {
	return (
		<div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
			<p className="text-sm font-medium text-muted-foreground">Kucedr</p>
			<h1 className="mt-3 text-balance text-3xl font-medium leading-snug tracking-tight text-foreground">
				One personal assistant.
				<br />
				Unlimited tools.
			</h1>
		</div>
	);
}
