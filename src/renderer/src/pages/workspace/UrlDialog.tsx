import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { RemoteImage } from '@/components/remote-image';

interface WorkspaceUrlDialogProps {
	readonly onClose: () => void;
	readonly onInsert: (url: string, alt: string) => void;
}

export function WorkspaceUrlDialog({ onClose, onInsert }: WorkspaceUrlDialogProps): React.JSX.Element {
	const { t } = useTranslation();
	const [url, setUrl] = useState('');
	const [alt, setAlt] = useState('');
	const valid = URL.canParse(url.trim()) && new URL(url.trim()).protocol === 'https:';
	return (
		<Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
			<DialogContent showCloseButton={false}>
				<form className="grid gap-4" onSubmit={(event) => {
					event.preventDefault();
					if (valid) onInsert(url.trim(), alt.trim());
				}}>
					<DialogHeader>
						<DialogTitle>{t('workspaceEditor.insertUrlTitle', 'Insert image from URL')}</DialogTitle>
						<DialogDescription>{t('workspaceEditor.insertUrlDescription', 'The image stays online and is linked, not downloaded.')}</DialogDescription>
					</DialogHeader>
					<Input autoFocus aria-label={t('insertImageDialog.imageUrl', 'Image URL')} placeholder="https://example.com/image.png" value={url} onChange={(event) => setUrl(event.target.value)} />
					<Input aria-label={t('welcome.workspaceDescription', 'Description')} placeholder={t('workspaceEditor.descriptionOptional', 'Description (optional)')} value={alt} onChange={(event) => setAlt(event.target.value)} />
					{url.trim() && !valid ? <p className="text-sm text-destructive" role="alert">{t('workspaceEditor.invalidUrl', 'Enter a valid https:// URL.')}</p> : null}
					{valid ? <div className="justify-self-center [&_img]:max-h-48 [&_img]:rounded-md [&_img]:object-contain"><RemoteImage key={url.trim()} src={url.trim()} alt="" /></div> : null}
					<DialogFooter>
						<DialogClose render={<Button type="button" variant="outline">{t('common.cancel', 'Cancel')}</Button>} />
						<Button type="submit" disabled={!valid}>{t('insertImageDialog.insert', 'Insert')}</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
