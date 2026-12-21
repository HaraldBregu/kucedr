import { Ban, CircleCheck, Clock, Hand } from 'lucide-react';
import type { AgentToolConfiguration } from '../../../../../../../shared/agent_tools';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

type ToolPermission = AgentToolConfiguration['permission'];

export function ToolPermissionControl({
	name,
	value,
	expiresAt,
	workspace,
	disabled,
	onChange,
	onAllowFor,
}: {
	readonly name: string;
	readonly value: ToolPermission;
	readonly expiresAt?: string;
	readonly workspace?: string;
	readonly disabled: boolean;
	readonly onChange: (value: ToolPermission) => void;
	readonly onAllowFor?: (expiresAt: string) => void;
}): React.JSX.Element {
	const timed = value === 'allow' && expiresAt !== undefined;
	const options = [
		{
			value: 'allow' as const,
			label: workspace && !timed ? 'Always Allow (one workspace only)' : 'Always Allow',
			icon: CircleCheck,
		},
		...(onAllowFor
			? [
					{
						value: 'hour' as const,
						label: timed
							? `Allowed until ${new Date(expiresAt).toLocaleTimeString()}${workspace ? ' (one workspace only)' : ''}`
							: 'Allow for 1 hour',
						icon: Clock,
					},
				]
			: []),
		{ value: 'ask' as const, label: 'Ask', icon: Hand },
		{ value: 'deny' as const, label: 'Deny', icon: Ban },
	];

	return (
		<TooltipProvider delay={400}>
			<ToggleGroup
				type="single"
				value={timed && onAllowFor ? 'hour' : value}
				disabled={disabled}
				aria-label={`Permission: ${name}`}
				className="gap-0.5 rounded-lg bg-muted p-0.5"
				onValueChange={(next) => {
					if (next === 'hour') onAllowFor?.(new Date(Date.now() + 60 * 60_000).toISOString());
					else if (next) onChange(next as ToolPermission);
				}}
			>
				{options.map(({ value: optionValue, label, icon: Icon }) => (
					<Tooltip key={optionValue}>
						<TooltipTrigger
							render={
								<ToggleGroupItem
									value={optionValue}
									aria-label={`${name}: ${label}`}
									className="size-7 min-w-0 rounded-md p-0 text-muted-foreground hover:text-foreground data-[pressed]:bg-background data-[pressed]:text-foreground data-[pressed]:shadow-sm"
								>
									<Icon aria-hidden="true" />
								</ToggleGroupItem>
							}
						/>
						<TooltipContent>{label}</TooltipContent>
					</Tooltip>
				))}
			</ToggleGroup>
		</TooltipProvider>
	);
}
