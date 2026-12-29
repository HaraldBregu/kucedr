import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LoaderIcon } from '@kucedr/icons';
import { useNow } from '@/components/hooks/use-now';
import { cn } from '@/lib/utils';

export function LoadingState({ label, startedAtMs, className }: {
  label?: string;
  startedAtMs?: number;
  className?: string;
}) {
  const { t } = useTranslation();
  const [start] = useState(() => startedAtMs ?? Date.now());
  const now = useNow(true, 1000);
  const total = Math.floor(Math.max(0, now - start) / 1000);
  const elapsed = total < 60 ? `${total}s` : `${Math.floor(total / 60)}m ${total % 60}s`;

  return (
    <span className={cn('flex w-fit items-center gap-2.5 text-foreground', className)}>
      <LoaderIcon role="status" aria-label={t('common.loading', 'Loading')} className="size-4 animate-spin motion-reduce:animate-none" />
      <span className="text-13 font-medium">{label ?? t('chat.status.thinking', 'Thinking')}</span>
      <span role="timer" aria-label={t('chat.status.elapsed', { elapsed, defaultValue: 'Elapsed time {{elapsed}}' })} className="font-mono text-xs tabular-nums text-muted-foreground">{elapsed}</span>
    </span>
  );
}
