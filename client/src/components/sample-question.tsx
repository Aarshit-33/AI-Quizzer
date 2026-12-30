import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { OptionText } from '@/components/option-text';
import { optionStyle } from '@/lib/answers';

const OPTIONS = ['Mutual exclusion', 'Hold and wait', 'Circular wait', 'No preemption'];
const CORRECT = 2;

/** One real question to try without logging in. */
export function SampleQuestion() {
    const [chosen, setChosen] = useState<number>();
    const isDone = chosen !== undefined;
    return (
        <section aria-label="Try a question" className="max-w-lg border-t-2 border-foreground pt-5">
            <h2 className="mb-4 text-xl leading-snug font-bold text-balance">Two processes wait for each other's lock. Which deadlock condition goes away if everyone takes the locks in the same order?</h2>
            <div className="grid gap-2 sm:grid-cols-2">
                {OPTIONS.map((option, i) => (
                    <button key={option} type="button" disabled={isDone} onClick={() => setChosen(i)} className={`${optionStyle(chosen === i)} text-base`}>
                        <OptionText index={i}>{option}</OptionText>
                        {isDone && i === CORRECT && <Check className="size-5 shrink-0" aria-hidden />}
                        {chosen === i && i !== CORRECT && <X className="size-5 shrink-0" aria-hidden />}
                    </button>
                ))}
            </div>
            <p role="status" className="mt-3 min-h-10 text-sm">
                {isDone
                    ? <>{chosen === CORRECT ? 'Correct.' : 'No, it is circular wait.'} With one fixed order, nobody can hold a later lock while waiting for an earlier one.</>
                    : <span className="text-muted-foreground">Try it. No account needed.</span>}
            </p>
        </section>
    );
}
