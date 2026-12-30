import { cn } from '@/lib/utils';

export const LETTERS = ['A', 'B', 'C', 'D'];

/** "missed" is the correct answer that was not chosen. */
export type OptionState = 'open' | 'right' | 'wrong' | 'missed';

export function optionState(option: number, chosen: number | null | undefined, correct: number): OptionState {
    if (option === correct) return option === chosen ? 'right' : 'missed';
    return option === chosen ? 'wrong' : 'open';
}

/** The looks of one answer to choose. The chosen one is filled in black. */
export const optionStyle = (isChosen: boolean) => cn(
    'flex min-h-14 w-full cursor-pointer items-center gap-4 rounded-lg border px-4 py-3 text-left text-lg leading-snug outline-none focus-visible:ring-3 focus-visible:ring-ring/40 has-focus-visible:ring-3 has-focus-visible:ring-ring/40 disabled:cursor-default',
    isChosen ? 'border-foreground bg-foreground font-semibold text-background' : 'border-border enabled:hover:border-foreground [label&]:hover:border-foreground',
);
