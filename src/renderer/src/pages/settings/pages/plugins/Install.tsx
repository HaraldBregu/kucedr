import { useTranslation } from 'react-i18next';
import type { AvailablePlugin } from '@shared/plugin_types';
import { Button } from '@/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/dialog';

export default function Install({
	plugin,
	onCancel,
	onConfirm,
}: {
	readonly plugin: AvailablePlugin | null;
	readonly onCancel: () => void;
	readonly onConfirm: (plugin: AvailablePlugin) => void;
}): React.JSX.Element {
	const { t } = useTranslation();

	return (
		<Dialog open={plugin !== null} onOpenChange={(nextOpen) => !nextOpen && onCancel()}>
			{plugin && (
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{t(
								plugin.update
									? 'settings.integrations.confirmUpdateTitle'
									: 'settings.integrations.confirmInstallTitle',
								{ name: plugin.title }
							)}
						</DialogTitle>
						<DialogDescription>
							{t('settings.integrations.confirmInstallDescription', {
								author: plugin.author,
								version: plugin.version,
							})}
						</DialogDescription>
					</DialogHeader>
					<ul className="list-disc pl-5 text-sm">
						{plugin.contains.map((kind) => (
							<li key={kind}>{t(`settings.tabs.${kind}`)}</li>
						))}
					</ul>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={onCancel}>
							{t('settings.integrations.cancel')}
						</Button>
						<Button type="button" onClick={() => onConfirm(plugin)}>
							{plugin.update
								? t('settings.integrations.marketplace.update')
								: t('settings.integrations.installed.install')}
						</Button>
					</DialogFooter>
				</DialogContent>
			)}
		</Dialog>
	);
}
