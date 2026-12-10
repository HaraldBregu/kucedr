import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Plug, UsersRound } from 'lucide-react';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { PersonaInfo } from '@shared/personas';
import { DEFAULT_WORKSPACE } from '@shared/workspaces_types';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
} from '../../components';
import { SettingsFilter } from '../../components/filter';
import { useSettingsFilter } from '../../hooks/filter';
import { describeMissing } from '../workspaces/details/missing';
import { Dependencies } from './Dependencies';

const PersonasPage: React.FC = () => {
	const { t } = useTranslation();
	const [personas, setPersonas] = useState<PersonaInfo[]>([]);
	const [loading, setLoading] = useState(true);
	const [errorMessage, setErrorMessage] = useState('');
	const filter = useSettingsFilter(personas, {
		text: (persona) => `${persona.manifest?.title ?? persona.name} ${persona.manifest?.description ?? ''}`,
		category: (persona) => persona.plugin?.name ?? t('settings.personas.yours'),
	});

	useEffect(() => {
		window.workspaces
			.personas(DEFAULT_WORKSPACE)
			.then((state) => setPersonas([...state.personas]), () => setErrorMessage(t('settings.personas.loadError')))
			.finally(() => setLoading(false));
	}, [t]);

	return (
		<SettingsPageShell>
			<SettingsPageHeader title={t('settings.personas.title')} description={t('settings.personas.description')} />

			<SettingsFilter filter={filter} />

			{errorMessage && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{errorMessage}
				</SettingsNotice>
			)}

			{!loading && personas.length === 0 && (
				<SettingsEmptyState
					icon={UsersRound}
					title={t('settings.personas.empty')}
					description={t('settings.personas.emptyDescription')}
				/>
			)}

			{(loading || personas.length > 0) && (
				<section className="pb-4">
					{loading ? (
						<SettingsPanel>
							<SettingsLoadingRows rows={2} />
						</SettingsPanel>
					) : (
						<div className="grid grid-cols-1 gap-3">
							{filter.items.map((persona) => (
								<Card key={persona.name} size="sm">
									<CardHeader className="flex flex-1 items-center gap-3">
										<div className="flex min-w-0 flex-1 flex-col gap-1">
											<CardTitle className="truncate">{persona.manifest?.title ?? persona.name}</CardTitle>
											<CardDescription>
												{persona.manifest?.description ??
													t('settings.workspaces.persona.invalid', { reason: persona.error })}
											</CardDescription>
											<Dependencies dependencies={persona.dependencies ?? []} />
											{persona.missing.length > 0 && (
												<p className="text-xs text-destructive">
													{persona.missing.map((item) => describeMissing(item, t)).join(' ')}
												</p>
											)}
											<span className="flex items-center gap-1 text-xs text-muted-foreground">
												<Plug className="size-3" aria-hidden="true" />
												{persona.plugin?.name ?? t('settings.personas.yours')}
											</span>
										</div>
									</CardHeader>
								</Card>
							))}
						</div>
					)}
				</section>
			)}
		</SettingsPageShell>
	);
};

export default PersonasPage;
