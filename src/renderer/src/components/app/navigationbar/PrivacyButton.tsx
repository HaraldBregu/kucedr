import { ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

export function PrivacyButton(): React.JSX.Element {
	const { t } = useTranslation();
	const title = t('navigationBar.privacy.title');

	return (
		<Popover>
			<Tooltip>
				<TooltipTrigger
					render={
						<PopoverTrigger asChild>
							<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label={title}>
								<ShieldCheck strokeWidth={1.8} />
							</Button>
						</PopoverTrigger>
					}
				/>
				<TooltipContent side="bottom">{title}</TooltipContent>
			</Tooltip>
			<PopoverContent align="end" className="flex flex-col gap-1">
				<div className="flex items-center justify-between gap-4">
					<Label htmlFor="navigation-privacy-mode">{title}</Label>
					<Switch id="navigation-privacy-mode" checked={false} disabled />
				</div>
				<p className="text-sm text-muted-foreground">{t('navigationBar.privacy.unavailable')}</p>
			</PopoverContent>
		</Popover>
	);
}
