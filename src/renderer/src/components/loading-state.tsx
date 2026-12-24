import { useState } from 'react';
import { LoaderIcon } from 'lucide-react';
import { useNow } from '@/components/hooks/use-now';
import { cn } from '@/lib/utils';

export function LoadingState({ label = 'Thinking', startedAtMs, className }: {
  label?: string;
  startedAtMs?: number;
  className?: string;
}) {
  const [start] = useState(() => startedAtMs ?? Date.now());
  const now = useNow(true, 1000);
  const total = Math.floor(Math.max(0, now - start) / 1000);
  const elapsed = total < 60 ? `${total}s` : `${Math.floor(total / 60)}m ${total % 60}s`;

  return (
    <span className={cn('flex w-fit items-center gap-2.5 text-foreground', className)}>
      <LoaderIcon role="status" aria-label="Loading" className="size-4 animate-spin motion-reduce:animate-none" />
      <span className="text-13 font-medium">{label}</span>
      <span role="timer" aria-label={`Elapsed time ${elapsed}`} className="font-mono text-xs tabular-nums text-muted-foreground">{elapsed}</span>
    </span>
  );
}
