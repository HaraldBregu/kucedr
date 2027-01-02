import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { SEARCH_ENGINES } from '@shared/engines';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { SettingsRow } from '../../components';

export function SearchRow({
	search,
	onChange,
}: {
	readonly search: string;
	readonly onChange: (search: string) => void;
}): ReactElement {
	const { t } = useTranslation();
	const host = (url: string): string => (URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, '') : url);
	const listed = SEARCH_ENGINES.find(({ url }) => host(url) === host(search));
	const engine = listed ?? { name: host(search), url: search };
	return (
		<SettingsRow
			title={t('settings.browser.search')}
			description={t('settings.browser.searchDescription')}
			actionClassName="w-auto justify-end"
			actions={
				<Select value={engine.url} onValueChange={(url) => url && onChange(url)}>
					<SelectTrigger
						size="sm"
						className="w-36 text-xs [&_svg]:size-3"
						aria-label={t('settings.browser.search')}
					>
						<SelectValue>{engine.name}</SelectValue>
					</SelectTrigger>
					<SelectContent>
						{[...SEARCH_ENGINES, ...(listed ? [] : [engine])].map(({ name, url }) => (
							<SelectItem key={url} value={url}>
								{name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			}
		/>
	);
}
