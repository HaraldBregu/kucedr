import React from 'react';
import { Folder, Play, Video, Volume2 } from '@kucedr/icons';
import { AudioPlayer } from '@/components/audio-player';
import type { LibraryFile } from '@shared/library_types';
import { libraryFileIcon } from './icon';
import { libraryFileUrl } from './url';

export function LibraryPreview({
	file,
	compact = false,
	tile = false,
	modal = false,
	fill = false,
}: {
	readonly file: LibraryFile;
	readonly compact?: boolean;
	readonly tile?: boolean;
	readonly modal?: boolean;
	readonly fill?: boolean;
}): React.JSX.Element {
	const url = libraryFileUrl(file.path);
	const frame = fill
		? 'size-full'
		: modal
			? 'h-[min(70vh,700px)] w-full'
			: compact
				? 'size-8 shrink-0'
				: tile
					? 'size-24'
					: 'aspect-[4/3] w-full';
	const background = tile ? '' : 'bg-muted/40';
	const assetBorder = tile ? 'border border-border/70' : '';
	const iconSize = compact ? 'size-4' : tile ? 'size-9' : fill ? 'size-10' : 'size-12';
	const fit = compact || tile || fill ? 'object-cover' : 'object-contain';
	if (file.kind === 'folder') {
		return (
			<div
				className={`flex items-center justify-center rounded-md text-muted-foreground ${background} ${assetBorder} ${frame}`}
			>
				<Folder className={iconSize} />
			</div>
		);
	}

	if (/\.(png|jpe?g|gif|webp|bmp|svg|ico|avif)$/i.test(file.name)) {
		return (
			<img
				src={url}
				alt={file.name}
				draggable={false}
				loading="lazy"
				className={`${frame} rounded-md ${background} ${fit}`}
			/>
		);
	}
	if (/\.(mp4|mov|webm|m4v)$/i.test(file.name)) {
		if (compact) {
			return (
				<div
					className={`flex items-center justify-center rounded-md text-muted-foreground ${background} ${frame}`}
				>
					<Video className={iconSize} />
				</div>
			);
		}
		if (!modal) {
			return (
				<div className={`relative overflow-hidden rounded-md ${assetBorder} ${frame}`}>
					<video
						src={url}
						preload="metadata"
						aria-label={file.name}
						className="size-full object-cover"
					/>
					<span className="pointer-events-none absolute inset-0 flex items-center justify-center text-white">
						<Play className={`${fill ? 'size-9' : 'size-7'} fill-current drop-shadow-md`} aria-hidden="true" />
					</span>
					<Video
						className={`pointer-events-none absolute ${fill ? 'top-2 right-2' : 'bottom-1 right-1'} size-4 text-white drop-shadow-md`}
						aria-hidden="true"
					/>
				</div>
			);
		}
		return (
			<video
				src={url}
				controls
				preload="metadata"
				aria-label={file.name}
				className={`${frame} rounded-md ${background} ${fit}`}
			/>
		);
	}
	if (/\.(mp3|wav|ogg|flac|m4a|aac|opus)$/i.test(file.name)) {
		if (!modal) {
			return (
				<div
					className={`flex items-center justify-center rounded-md text-muted-foreground ${background} ${assetBorder} ${frame}`}
				>
					<Volume2 className={iconSize} />
				</div>
			);
		}
		return (
			<div className="flex h-48 w-full flex-col items-center justify-center gap-4 rounded-md bg-muted/40 px-4">
				<Volume2 className="size-10 text-muted-foreground" />
				<AudioPlayer src={url} preload="none" ariaLabel={file.name} />
			</div>
		);
	}
	if (/\.pdf$/i.test(file.name) && modal) {
		return (
			<iframe
				src={url}
				title={file.name}
				loading="lazy"
				className={`${frame} rounded-md bg-muted/40`}
			/>
		);
	}
	return (
		<div
			className={`flex items-center justify-center rounded-md text-muted-foreground ${background} ${assetBorder} ${frame}`}
		>
			{React.createElement(libraryFileIcon(file.name), {
				className: iconSize,
			})}
		</div>
	);
}
