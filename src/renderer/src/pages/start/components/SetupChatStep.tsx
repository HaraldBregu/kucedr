import React, { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, CardContent } from '@/components/ui/card';
import { SetupCoding } from './SetupCoding';
import { SetupStepHeader } from './SetupStepHeader';
import { SetupService, type SetupAssistantProps } from './SetupService';
import { MODEL_SERVICE_DEFINITIONS, STEP_COPY } from '../setupConstants';
import { CUSTOM_PROVIDER_ID } from '@shared/providers/custom';

export function SetupChatStep({
	serviceStates,
	loadingModels,
	savingConfig,
	onServiceChange,
}: SetupAssistantProps): React.JSX.Element {
	const { t } = useTranslation();
	const [availableLocalModels, setAvailableLocalModels] = useState<string[]>([]);
	const [localProviderName, setLocalProviderName] = useState<string>();
	const assistantModelGroups = useMemo(
		() =>
			serviceStates.assistant.modelGroups.map((group) =>
				group.provider.id === CUSTOM_PROVIDER_ID && availableLocalModels.length > 0
					? {
							...group,
							provider: { ...group.provider, name: localProviderName ?? group.provider.name },
							models: availableLocalModels.map((id) => ({ id, name: id })),
						}
					: group
			),
		[availableLocalModels, localProviderName, serviceStates.assistant.modelGroups]
	);

	useEffect(() => {
		if (!window.provider) return;
		let cancelled = false;
		void window.provider
			.list('models')
			.then((providers) => providers.find((provider) => provider.id === CUSTOM_PROVIDER_ID))
			.then(async (provider) => {
				if (!provider) return [];
				if (!cancelled) setLocalProviderName(provider.name);
				return window.provider.listCustomModels({ id: provider.id });
			})
			.then((models) => {
				if (!cancelled) setAvailableLocalModels(models);
			})
			.catch(() => undefined);
		return () => {
			cancelled = true;
		};
	}, []);

	return (
		<div className="mx-auto flex min-h-full w-full min-w-0 max-w-2xl flex-col py-8">
			<SetupStepHeader title={t(STEP_COPY.chat.title)} description={t(STEP_COPY.chat.description)} />
			<div className="mt-6 grid min-w-0 gap-4">
				<section aria-label={t('start.chatModel.section')} className="min-w-0">
					<Card size="sm" className="gap-0! p-0!">
						<CardContent className="p-0!">
							<SetupService
								service={MODEL_SERVICE_DEFINITIONS.find((service) => service.id === 'assistant')!}
								state={{ ...serviceStates.assistant, modelGroups: assistantModelGroups }}
								disabled={loadingModels || savingConfig}
								onChange={onServiceChange}
							/>
						</CardContent>
					</Card>
				</section>
				<SetupCoding />
			</div>
		</div>
	);
}
