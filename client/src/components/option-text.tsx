import type { ReactNode } from 'react';
import { LETTERS } from '@/lib/answers';

/** The letter and text of one answer to choose. */
export function OptionText({ index, children }: { index: number; children: ReactNode }) {
    return (
        <>
            <span aria-hidden className="w-4 shrink-0 font-bold opacity-60">{LETTERS[index]}</span>
            <span className="min-w-0 flex-1 wrap-anywhere">{children}</span>
        </>
    );
}
