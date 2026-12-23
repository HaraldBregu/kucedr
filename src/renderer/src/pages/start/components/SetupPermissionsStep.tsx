import React from 'react';
import { useTranslation } from 'react-i18next';
import { IS_MAC } from '@/lib/platform';
import { SystemAccess } from '../../settings/components/access';
import { SYSTEM_GRANTS } from '../../settings/components/grants';
import Sandbox from '../../settings/pages/permissions/Sandbox';
import { STEP_COPY } from '../setupConstants';
import { SetupStepHeader } from './SetupStepHeader';

export function SetupPermissionsStep(): React.JSX.Element {
	const { t } = useTranslation();

	return (
		<div className="mx-auto flex min-h-full w-full min-w-0 max-w-2xl flex-col py-8">
			<SetupStepHeader
				title={t(STEP_COPY.permissions.title)}
				description={t(STEP_COPY.permissions.description)}
			/>
			<div className="mt-6 flex flex-col gap-4">
				{SYSTEM_GRANTS.length > 0 && <SystemAccess />}
				{!IS_MAC && <Sandbox />}
			</div>
		</div>
	);
}
