import { useTranslation } from 'react-i18next';
import { FileCodeIcon, FileImageIcon, FileTextIcon, TableIcon } from '@kucedr/icons';
import {
	Attachment,
	AttachmentContent,
	AttachmentDescription,
	AttachmentGroup,
	AttachmentMedia,
	AttachmentTitle,
} from '@/components/ui/attachment';
import { Preview } from '../attachments/Preview';
import { formatFileSize } from '../attachments/size';
import type { UserAttachment } from '../context/state';

export function Attachments({ attachments }: { readonly attachments: readonly UserAttachment[] }): React.JSX.Element {
	const { t } = useTranslation();
	const images = attachments.filter((attachment) => attachment.kind === 'image');
	const files = attachments.filter((attachment) => attachment.kind !== 'image');
	const imageColumns = Math.min(images.length, 4);

	return (
		<>
			{images.length > 0 ? (
				<AttachmentGroup
					role="group"
					aria-label={t('attachments.images', 'Attached images')}
					className="grid max-w-full gap-0 overflow-hidden! rounded-[16px] py-0"
					style={{
						width: `${imageColumns * 4}rem`,
						gridTemplateColumns: `repeat(${imageColumns}, minmax(0, 1fr))`,
					}}
				>
					{images.map((attachment, index) => (
						<Attachment
							key={`${attachment.name}-${index}`}
							role="group"
							aria-label={attachment.name}
							size="sm"
							className="w-full min-w-0 overflow-hidden rounded-none border-0 has-data-[slot=attachment-media]:p-0"
						>
							<AttachmentMedia variant="image" className="w-full! rounded-[inherit]">
								{attachment.file || attachment.path ? <Preview file={attachment.file} path={attachment.path} name={attachment.name} mimeType={attachment.mimeType} /> : <FileImageIcon />}
							</AttachmentMedia>
						</Attachment>
					))}
				</AttachmentGroup>
			) : null}
			{files.length > 0 ? (
				<AttachmentGroup
					role="list"
					aria-label={t('attachments.files', 'Attached files')}
					className="ml-auto w-64 max-w-full flex-col gap-2 overflow-x-visible!"
				>
					{files.map((attachment, index) => {
						const Icon = /\.(csv|xlsx?|ods)$/i.test(attachment.name)
							? TableIcon
							: /\.(jsx?|tsx?|json|html|css|py|sh)$/i.test(attachment.name)
								? FileCodeIcon
								: FileTextIcon;
						return (
							<Attachment
								key={`${attachment.name}-${index}`}
								role="listitem"
								size="sm"
								className="w-full rounded-[16px] has-data-[slot=attachment-content]:px-3 has-data-[slot=attachment-content]:py-2.5 has-data-[slot=attachment-media]:p-2.5"
							>
								<AttachmentMedia><Icon /></AttachmentMedia>
								<AttachmentContent>
									<AttachmentTitle title={attachment.name}>{attachment.name}</AttachmentTitle>
									<AttachmentDescription>
										{attachment.name.split('.').pop()?.toUpperCase() ?? 'FILE'} · {formatFileSize(attachment.bytes)}
									</AttachmentDescription>
								</AttachmentContent>
							</Attachment>
						);
					})}
				</AttachmentGroup>
			) : null}
		</>
	);
}
