import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import {
	AlertTriangle,
	ChevronRight,
	Folder,
	Plug,
	SquareTerminal,
	Sparkles,
	Tag,
	User,
} from 'lucide-react';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Item, ItemActions, ItemContent, ItemTitle } from '@/components/ui/item';
import { Switch } from '@/components/ui/switch';
import {
	SKILL_EXTERNAL_SOURCES,
	type SkillInfo,
	type SkillSourceInfo,
} from '../../../../../../shared/skills_types';
import {
	SettingsEmptyState,
	SettingsLoadingRows,
	SettingsNotice,
	SettingsPageHeader,
	SettingsPageShell,
	SettingsPanel,
	SettingsSection,
} from '../../components';
import { SettingsFilter } from '../../components/filter';
import { useSettingsFilter } from '../../hooks/filter';

function getErrorMessage(error: unknown, fallback: string): string {
	if (error instanceof Error && error.message.trim().length > 0) {
		return error.message;
	}
	return fallback;
}

function sourceLabel(skill: SkillInfo, local: string): string {
	return (
		skill.plugin?.name ??
		SKILL_EXTERNAL_SOURCES.find((source) => source.id === skill.source)?.name ??
		local
	);
}

const SkillsPage: React.FC = () => {
	const { t } = useTranslation();
	const navigate = useNavigate();
	const [skills, setSkills] = useState<SkillInfo[]>([]);
	const [sources, setSources] = useState<SkillSourceInfo[]>([]);
	const [toggling, setToggling] = useState('');
	const [loading, setLoading] = useState(true);
	const [errorMessage, setErrorMessage] = useState('');
	const localLabel = t('settings.filter.categories.local');
	const filter = useSettingsFilter(skills, {
		text: (skill) => `${skill.manifest.name} ${skill.manifest.description}`,
		category: (skill) => sourceLabel(skill, localLabel),
	});
	const open = (skill: SkillInfo): void => {
		void navigate(`/settings/skills/skilldetails/${encodeURIComponent(skill.id)}`);
	};

	const loadSkills = useCallback(async (): Promise<void> => {
		setLoading(true);
		setErrorMessage('');
		try {
			const [list, external] = await Promise.all([window.skills.list(), window.skills.sources()]);
			setSkills(list);
			setSources(external);
		} catch (error) {
			setErrorMessage(getErrorMessage(error, t('settings.skills.loadError')));
		} finally {
			setLoading(false);
		}
	}, [t]);

	useEffect(() => {
		void loadSkills();
	}, [loadSkills]);

	const toggleSource = async (id: string, enabled: boolean): Promise<void> => {
		setToggling(id);
		setErrorMessage('');
		try {
			await window.skills.setSourceEnabled(id, enabled);
			await loadSkills();
		} catch (error) {
			setErrorMessage(getErrorMessage(error, t('settings.skills.sourceError')));
		} finally {
			setToggling('');
		}
	};

	return (
		<SettingsPageShell>
			<SettingsPageHeader
				title={t('settings.tabs.skills')}
				description={t('settings.skills.description')}
			/>

			<SettingsFilter filter={filter} />

			{errorMessage && (
				<SettingsNotice variant="destructive" icon={AlertTriangle}>
					{errorMessage}
				</SettingsNotice>
			)}

			{sources.length > 0 && (
				<SettingsSection
					title={t('settings.skills.sources')}
					description={t('settings.skills.sourcesDescription')}
				>
					<SettingsPanel>
						{sources.map((source) => (
							<Item
								key={source.id}
								variant="outline"
								size="md"
								className="border-b border-border/60 last:border-b-0 px-5 py-4"
							>
								<ItemContent className="min-w-0">
									<ItemTitle>{source.name}</ItemTitle>
									<p className="truncate font-mono text-xs text-muted-foreground">{source.directory}</p>
								</ItemContent>
								<ItemActions className="ml-auto flex-none items-center gap-3">
									<span className="text-xs text-muted-foreground">
										{source.count > 0
											? t('settings.skills.sourceCount', { count: source.count })
											: t('settings.skills.sourceMissing')}
									</span>
									<Switch
										checked={source.enabled}
										disabled={toggling === source.id}
										aria-label={source.name}
										onCheckedChange={(enabled) => void toggleSource(source.id, enabled)}
									/>
								</ItemActions>
							</Item>
						))}
					</SettingsPanel>
				</SettingsSection>
			)}

			{!loading && skills.length === 0 && (
				<SettingsEmptyState
					icon={Sparkles}
					title={t('settings.skills.empty')}
					description={t('settings.skills.emptyDescription')}
				/>
			)}

			{(loading || skills.length > 0) && (
				<section className="pb-4">
					{loading ? (
						<SettingsPanel>
							<SettingsLoadingRows rows={2} />
						</SettingsPanel>
					) : (
						<div className="grid grid-cols-1 gap-3">
							{filter.items.map((skill) => (
								<Card
									key={skill.id}
									size="sm"
									role="link"
									tabIndex={0}
									className="cursor-pointer transition-colors hover:bg-muted hover:ring-foreground/20 focus-visible:bg-muted focus-visible:ring-foreground/20"
									onClick={() => open(skill)}
									onKeyDown={(event) => {
										if (
											event.target === event.currentTarget &&
											(event.key === 'Enter' || event.key === ' ')
										) {
											event.preventDefault();
											open(skill);
										}
									}}
								>
									<CardHeader className="flex flex-1 items-center gap-3">
										<div className="flex min-w-0 flex-1 flex-col gap-1">
											<CardTitle className="truncate">{skill.manifest.name}</CardTitle>
											<p className="line-clamp-2 text-xs text-muted-foreground">
												{skill.manifest.description || t('settings.skills.noDescription')}
											</p>
											<div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
												{skill.manifest.metadata?.category && (
													<span className="flex items-center gap-1">
														<Folder className="size-3" aria-hidden="true" />
														{skill.manifest.metadata.category}
													</span>
												)}
												{skill.manifest.metadata?.version && (
													<span className="flex items-center gap-1">
														<Tag className="size-3" aria-hidden="true" />
														<span className="sr-only">{t('settings.skills.detailVersion')}</span>
														{skill.manifest.metadata.version}
													</span>
												)}
												{skill.manifest.metadata?.author && (
													<span className="flex items-center gap-1">
														<User className="size-3" aria-hidden="true" />
														<span className="sr-only">{t('settings.skills.detailAuthor')}</span>
														{skill.manifest.metadata.author}
													</span>
												)}
												{skill.manifest.harnesses?.length ? (
													<span className="flex items-center gap-1">
														<SquareTerminal className="size-3" aria-hidden="true" />
														<span className="sr-only">{t('settings.skills.detailHarnesses')}</span>
														{skill.manifest.harnesses.join(', ')}
													</span>
												) : null}
												<span className="flex items-center gap-1">
													<Plug className="size-3" aria-hidden="true" />
													{sourceLabel(skill, localLabel)}
												</span>
											</div>
										</div>
										<ChevronRight className="size-4 shrink-0 text-muted-foreground" />
									</CardHeader>
								</Card>
							))}
						</div>
					)}
				</section>
			)}
		</SettingsPageShell>
	);
};

export default SkillsPage;
