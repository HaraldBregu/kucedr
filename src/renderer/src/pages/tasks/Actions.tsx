import type { ReactElement, ReactNode } from 'react';
import { History, Inbox, Plus, Settings2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';

// The navigation bar buttons of the tasks page: new task, the task settings pages, and the sidebar toggle.
export function TaskActions({ create, children }: { readonly create: boolean; readonly children?: ReactNode }): ReactElement {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const newTitle = t('settings.cron.form.newTitle');
	const settings = t('navigationBar.taskSettings');
	return (
		<>
			{create && (
				<Tooltip>
					<TooltipTrigger
						render={
							<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label={newTitle} onClick={() => navigate('/tasks/new')}>
								<Plus strokeWidth={1.8} />
							</Button>
						}
					/>
					<TooltipContent side="bottom">{newTitle}</TooltipContent>
				</Tooltip>
			)}
			<DropdownMenu>
				<Tooltip>
					<TooltipTrigger
						render={
							<DropdownMenuTrigger asChild>
								<Button type="button" variant="ghost" size="icon" className="size-8 rounded-full" aria-label={settings}>
									<Settings2 strokeWidth={1.8} />
								</Button>
							</DropdownMenuTrigger>
						}
					/>
					<TooltipContent side="bottom">{settings}</TooltipContent>
				</Tooltip>
				<DropdownMenuContent align="end" side="bottom" className="w-56">
					<DropdownMenuItem onSelect={() => navigate('/settings/tasks')}>
						<Settings2 />
						{t('navigationBar.taskDefaults')}
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => navigate('/settings/tasks/history')}>
						<History />
						{t('settings.cron.history.pageTitle')}
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={() => navigate('/settings/tasks/inbox')}>
						<Inbox />
						{t('settings.cron.inbox.pageTitle')}
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
			{children}
		</>
	);
}
