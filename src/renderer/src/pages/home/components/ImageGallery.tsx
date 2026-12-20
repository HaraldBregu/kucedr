import { useState, type ReactElement } from 'react';
import { cn } from '@/lib/utils';
import { Zoomable } from '@/components/zoomable';

export function ImageGallery({
	paths,
	toSource,
	onContextMenu,
}: {
	readonly paths: readonly string[];
	readonly toSource: (path: string) => string;
	readonly onContextMenu: (path: string) => void;
}): ReactElement | null {
	const [selectedIndex, setSelectedIndex] = useState(0);
	const index = paths[selectedIndex] ? selectedIndex : 0;
	const selectedPath = paths[index];
	if (!selectedPath) return null;

	if (paths.length === 1) {
		return (
			<div className="w-1/2 overflow-hidden rounded-lg border border-border/50 bg-muted">
				<Zoomable key={selectedPath}>
					<img
						src={toSource(selectedPath)}
						alt="Generated image"
						className="block h-auto max-h-[70vh] w-full object-contain"
						onContextMenu={() => onContextMenu(selectedPath)}
					/>
				</Zoomable>
			</div>
		);
	}

	return (
		<div className="flex w-full min-w-0 gap-2" aria-label="Generated images">
			<div className="min-w-0 basis-1/2 self-start overflow-hidden rounded-lg border border-border/50 bg-muted">
				<Zoomable key={selectedPath}>
					<img
						src={toSource(selectedPath)}
						alt={`Generated image ${index + 1} of ${paths.length}`}
						className="block h-auto max-h-[70vh] w-full object-contain"
						onContextMenu={() => onContextMenu(selectedPath)}
					/>
				</Zoomable>
			</div>
			<div className="relative min-w-0 basis-1/2">
				<div
					className="absolute inset-y-0 -left-1 flex flex-col items-start gap-2 overflow-y-auto px-1"
					aria-label="Choose generated image"
				>
					{paths.map((path, pathIndex) => (
						<button
							key={path}
							type="button"
							className={cn(
								'aspect-square w-16 shrink-0 overflow-hidden rounded-lg border bg-muted transition-[filter] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2',
								pathIndex === index
									? 'border-border/50'
									: 'border-border/50 brightness-50 hover:border-foreground/50 hover:brightness-75'
							)}
							aria-label={`Show generated image ${pathIndex + 1} of ${paths.length}`}
							aria-pressed={pathIndex === index}
							onClick={() => setSelectedIndex(pathIndex)}
							onContextMenu={() => onContextMenu(path)}
						>
							<img src={toSource(path)} alt="" className="size-full object-cover" />
						</button>
					))}
				</div>
			</div>
		</div>
	);
}
