import React from 'react';

export function LandingStep(): React.JSX.Element {
	return (
		<div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
			<h1 className="text-balance text-3xl font-medium leading-snug tracking-tight text-foreground">
				One personal assistant.
				<br />
				Unlimited tools.
			</h1>
			<p className="mt-6 max-w-xl text-balance text-lg leading-[1.4] tracking-[-0.01em] text-muted-foreground">
				<span className="text-foreground">Choose what Kucedr can access on your computer.</span>{' '}
				Schedule recurring work and extend your assistant with AI models, skills and apps.
			</p>
		</div>
	);
}
