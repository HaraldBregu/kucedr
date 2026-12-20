import React from 'react';

export function LandingStep(): React.JSX.Element {
	return (
		<div className="flex min-h-full flex-col items-center justify-center py-10 text-center">
			<h1 className="text-balance text-3xl font-medium leading-snug tracking-tight text-foreground">
				One personal assistant.
				<br />
				Unlimited tools.
			</h1>
			<p className="mt-4 max-w-md text-balance text-sm text-muted-foreground">
				Choose what Kucedr can access on your computer. Schedule recurring work and extend your
				assistant with AI models, skills and apps.
			</p>
		</div>
	);
}
