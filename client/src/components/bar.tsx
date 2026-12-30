import { cn } from '@/lib/utils';

/** Shows a share from 0 to 1. The text next to it must say the same. */
export function Bar({ share, isWeak }: { share: number; isWeak?: boolean }) {
    return (
        <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-border">
            <span className={cn('block h-full rounded-full', isWeak ? 'bg-signal' : 'bg-foreground')} style={{ width: `${share * 100}%` }} />
        </span>
    );
}
