import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { initials } from '@/spaces/initials';
import { presets } from '@/spaces/presets';
import { shapes } from '@/spaces/shapes';
import { DEFAULT_WORKSPACE, type WorkspaceInfo } from '@shared/workspaces_types';

export function Space({
	workspace,
	large = false,
	smallAvatar = false,
	title = workspace.id === DEFAULT_WORKSPACE ? undefined : workspace.name,
	subtitle,
	showAvatarLabel = true,
}: {
	readonly workspace: WorkspaceInfo;
	readonly large?: boolean;
	readonly smallAvatar?: boolean;
	readonly title?: string;
	readonly subtitle?: string;
	readonly showAvatarLabel?: boolean;
}): ReactElement {
	const { t } = useTranslation();
	const name = title ?? (workspace.id === DEFAULT_WORKSPACE ? t('spaces.personal') : workspace.name);
	const ground = presets[workspace.preset ?? 0];
	const shape = workspace.shape ?? 'circle';
	const status = workspace.missing
		? t('spaces.missing')
		: [
				workspace.running ? t('spaces.running', { count: workspace.running }) : '',
				workspace.waiting ? t('spaces.waiting', { count: workspace.waiting }) : '',
			]
				.filter(Boolean)
				.join(' · ');
	return (
		<>
			{shape !== 'none' && (
				<Avatar className={`${large ? 'size-5.5' : smallAvatar ? 'size-4' : 'size-5'} ${shapes[shape]} text-white ${ground}`}>
					{workspace.image && <AvatarImage src={workspace.image} alt="" className="object-cover" />}
					<AvatarFallback
						className={`${shapes[shape]} font-medium text-white ${large ? 'text-sm' : smallAvatar ? 'text-[10px]' : 'text-xs'} ${ground}`}
					>
						{showAvatarLabel ? initials(name) : null}
					</AvatarFallback>
				</Avatar>
			)}
			<span className="grid min-w-0 flex-1 truncate text-left leading-tight group-data-[collapsible=icon]:hidden">
				<span className={large ? 'truncate text-base font-medium' : 'truncate'}>{name}</span>
				{large ? null : subtitle ? (
					<span className="truncate text-[10px] text-muted-foreground">{subtitle}</span>
				) : status ? (
					<span className="truncate text-xs text-muted-foreground">{status}</span>
				) : null}
			</span>
		</>
	);
}
