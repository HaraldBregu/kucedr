import React from 'react';
import { useTranslation } from 'react-i18next';
import { ModelProviderSelect, toModelProviderGroups } from '@/components/model-provider-select';
import type { useChatModel } from './chatmodel';

export function SubagentSelect({
	model,
}: {
	readonly model: ReturnType<typeof useChatModel>;
}): React.JSX.Element {
	const { t } = useTranslation();
	const { state, subagentModel, handleSubagentModelChange } = model;

	return (
		<ModelProviderSelect
			inline
			compactPopover
			buttonClassName="border-border dark:border-input"
			idPrefix="subagent"
			providerGroups={toModelProviderGroups(state.modelGroups)}
			providerId={subagentModel.providerId}
			modelId={subagentModel.modelId}
			onChange={handleSubagentModelChange}
			disabled={state.loading || state.saving || state.modelGroups.length === 0}
			showFieldLabel={false}
			labels={{
				label: t('settings.modelServices.subagentModel'),
				placeholder: t('settings.modelServices.subagentModelDisabled'),
			}}
		/>
	);
}
