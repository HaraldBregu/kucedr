import React from 'react';
import { useTranslation } from 'react-i18next';
import { X } from '@kucedr/icons';
import { Button } from '@/components/ui/button';
import { ModelProviderSelect, toModelProviderGroups } from '@/components/model-provider-select';
import type { useChatModel } from './chatmodel';

export function SubagentSelect({
	model,
}: {
	readonly model: ReturnType<typeof useChatModel>;
}): React.JSX.Element {
	const { t } = useTranslation();
	const { state, subagentModel, handleSubagentModelChange, handleSubagentModelClear } = model;
	const busy = state.loading || state.saving;

	return (
		<div className="flex items-center gap-1">
			<ModelProviderSelect
				inline
				compactPopover
				buttonClassName="border-border dark:border-input"
				idPrefix="subagent"
				providerGroups={toModelProviderGroups(state.modelGroups)}
				providerId={subagentModel.providerId}
				modelId={subagentModel.modelId}
				onChange={handleSubagentModelChange}
				disabled={busy || state.modelGroups.length === 0}
				showFieldLabel={false}
				labels={{
					label: t('settings.modelServices.subagentModel'),
					placeholder: t('settings.modelServices.subagentModelDisabled'),
				}}
			/>
			{subagentModel.providerId && (
				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="size-8"
					disabled={busy}
					aria-label={t('settings.modelServices.subagentModelClear')}
					onClick={handleSubagentModelClear}
				>
					<X className="size-3.5" />
				</Button>
			)}
		</div>
	);
}
