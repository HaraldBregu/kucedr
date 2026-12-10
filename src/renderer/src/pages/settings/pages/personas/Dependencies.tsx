import React from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import type { PersonaDependency } from '@shared/personas';
import { cn } from '@/lib/utils';

/** One line per thing the persona names: what it is, whether it is installed, and the plugin that brings it. */
export function Dependencies({
	dependencies,
}: {
	readonly dependencies: readonly PersonaDependency[];
}): React.JSX.Element | null {
	const { t } = useTranslation();
	if (dependencies.length === 0) return null;
	return (
		<ul className="flex flex-col gap-0.5 text-xs text-muted-foreground">
			{dependencies.map((dependency) => (
				<li key={`${dependency.kind}:${dependency.modelKind ?? ''}:${dependency.id}`} className="flex flex-wrap items-center gap-x-1.5">
					<span className="font-medium text-foreground">
						{dependency.modelKind
							? t(`settings.personas.models.${dependency.modelKind}`)
							: t(`settings.personas.kinds.${dependency.kind}`)}
					</span>
					<span>{dependency.id}</span>
					<span>·</span>
					<span>{t(dependency.required ? 'settings.personas.required' : 'settings.personas.preferred')}</span>
					<span>·</span>
					<span className={cn(!dependency.installed && dependency.required && 'text-destructive')}>
						{t(dependency.installed ? 'settings.personas.installed' : 'settings.personas.notInstalled')}
					</span>
					{dependency.plugin && (
						<>
							<span>·</span>
							<Link
								className="underline underline-offset-2 hover:text-foreground"
								to={
									dependency.plugin.installed
										? `/settings/plugins/${encodeURIComponent(dependency.plugin.id)}`
										: `/settings/plugins/marketplace/${encodeURIComponent(dependency.plugin.id)}`
								}
							>
								{t(dependency.plugin.installed ? 'settings.personas.from' : 'settings.personas.get', {
									plugin: dependency.plugin.name ?? dependency.plugin.id,
								})}
							</Link>
						</>
					)}
				</li>
			))}
		</ul>
	);
}
