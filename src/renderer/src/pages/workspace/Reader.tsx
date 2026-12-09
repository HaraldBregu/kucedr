import { useTranslation } from 'react-i18next';
import { READER_FONTS, READER_HEADING_FONTS, READER_THEMES, type WorkspaceReader } from '@shared/app_types';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

const OPTIONS = { theme: READER_THEMES, font: READER_FONTS, headingFont: READER_HEADING_FONTS };

const FONTS: Partial<Record<string, string>> = { system: 'System', literata: 'Literata', source: 'Source Serif', inter: 'Inter', atkinson: 'Atkinson' };

interface ReaderOptionProps {
	readonly name: keyof WorkspaceReader;
	readonly value: WorkspaceReader;
	readonly onChange: (next: WorkspaceReader) => void;
}

export function ReaderOption({ name, value, onChange }: ReaderOptionProps): React.JSX.Element {
	const { t } = useTranslation();
	if (name === 'size') {
		return (
			<div className="flex items-center gap-2">
				<input type="range" min={12} max={22} step={1} value={value.size} aria-label={t('settings.editor.textSize')} aria-valuetext={`${value.size}px`} className="w-40 accent-primary" onChange={(event) => onChange({ ...value, size: Number(event.target.value) })} />
				<span className="w-9 text-right text-xs tabular-nums text-muted-foreground">{value.size}px</span>
			</div>
		);
	}
	return (
		<ToggleGroup type="single" variant="outline" value={value[name]} aria-label={t(`settings.editor.${name}`)} className="flex-wrap justify-start" onValueChange={(next) => { if (next) onChange({ ...value, [name]: next }); }}>
			{OPTIONS[name].map((option) => <ToggleGroupItem key={option} value={option} className="h-7 min-w-0 px-2.5 text-xs">{name === 'font' && option === 'system' ? t('settings.editor.appFont') : (FONTS[option] ?? t(`settings.editor.${option}`))}</ToggleGroupItem>)}
		</ToggleGroup>
	);
}
