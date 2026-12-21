import React from 'react';
import { useTranslation } from 'react-i18next';
import { ModelProviderSelect, toModelProviderGroups } from '@/components/model-provider-select';
import type { useChatModel } from './chatmodel';

export function CompactSelect({
	model,
}: {
	readonly model: ReturnType<typeof useChatModel>;
}): React.JSX.Element {
	const { t } = useTranslation();
	const { state, compactModel, handleCompactModelChange } = model;

	return (
		<ModelProviderSelect
			inline
			compactPopover
			buttonClassName="border-border dark:border-input"
			idPrefix="compact"
			providerGroups={toModelProviderGroups(state.modelGroups)}
			providerId={compactModel.providerId}
			modelId={compactModel.modelId}
			onChange={handleCompactModelChange}
			disabled={state.loading || state.saving || state.modelGroups.length === 0}
			showFieldLabel={false}
			labels={{
				label: t('settings.modelServices.compactModel'),
				placeholder: t('settings.modelServices.compactModelDisabled'),
			}}
		/>
	);
}
