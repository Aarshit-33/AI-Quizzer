import { useEffect, useId, useRef, useState } from 'react';
import { CloudOff, Lightbulb } from 'lucide-react';
import { useFinishAttempt, useHint } from '@/api/quizzes';
import { FormError } from '@/components/form-parts';
import { OptionText } from '@/components/option-text';
import { RichText } from '@/components/rich-text';
import { Button } from '@/components/ui/button';
import ConfirmationDialog from '@/components/ui/ConfirmationDialog';
import { Spinner } from '@/components/ui/spinner';
import { useAnswers } from '@/hooks/use-answers';
import { useSecondsLeft } from '@/hooks/use-seconds-left';
import { LETTERS, optionStyle } from '@/lib/answers';
import { describeError } from '@/lib/errors';
import { formatClock, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { OpenAttempt, Question } from '@/types';

function Hint({ attemptId, questionId }: { attemptId: string; questionId: string }) {
    const [open, setOpen] = useState(false);
    const { data, error, isFetching, refetch } = useHint(attemptId, questionId, open);
    if (!open) return <Button variant="ghost" className="-ml-3" onClick={() => setOpen(true)}><Lightbulb aria-hidden /> Show a hint</Button>;
    return (
        <div role="status" className="flex items-start gap-2 rounded-lg bg-muted p-3">
            <Lightbulb className="mt-0.5 size-4 shrink-0" aria-hidden />
            {data ? <p><RichText text={data.hint} /></p> : error && !isFetching ? (
                <p>{describeError(error).message} <button type="button" className="link" onClick={() => refetch()}>Try again</button></p>
            ) : <Spinner />}
        </div>
    );
}

interface QuestionViewProps {
    attemptId: string;
    question: Question;
    chosen: number | undefined;
    onChoose: (option: number) => void;
    focusOnOpen: boolean;
}

function QuestionView({ attemptId, question, chosen, onChoose, focusOnOpen }: QuestionViewProps) {
    const id = useId();
    const heading = useRef<HTMLHeadingElement>(null);
    // Moves a screen reader to the new question after "Next".
    useEffect(() => {
        if (focusOnOpen) heading.current?.focus();
    }, [focusOnOpen]);
    return (
        <div role="radiogroup" aria-labelledby={id} className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-16">
            <div>
                <h2 id={id} ref={heading} tabIndex={-1} className="text-2xl leading-tight font-bold text-pretty outline-none wrap-anywhere sm:text-3xl"><RichText text={question.text} /></h2>
                <div className="mt-6 max-lg:hidden"><Hint attemptId={attemptId} questionId={question.id} /></div>
            </div>
            <div className="space-y-2">
                {question.options.map((option, i) => (
                    <label key={i} className={optionStyle(chosen === i)}>
                        <input type="radio" name={question.id} className="sr-only" checked={chosen === i} onChange={() => onChoose(i)} />
                        <OptionText index={i}><RichText text={option} /></OptionText>
                    </label>
                ))}
                <div className="pt-2 lg:hidden"><Hint attemptId={attemptId} questionId={question.id} /></div>
            </div>
        </div>
    );
}

function Clock({ seconds }: { seconds: number }) {
    return (
        <>
            <p role="timer" className="text-2xl font-bold text-signal tabular-nums"><span className="sr-only">Time left: </span>{formatClock(seconds)}</p>
            {/* Read aloud once, not every second. */}
            <p role="status" className="sr-only">{seconds <= 60 && seconds > 0 ? 'Less than a minute left' : ''}</p>
        </>
    );
}

export function TakeQuiz({ attempt }: { attempt: OpenAttempt }) {
    const { questions, quizTitle } = attempt;
    const { answers, choose, save, notSaved } = useAnswers(attempt);
    const finish = useFinishAttempt(attempt.id, save);
    const secondsLeft = useSecondsLeft(attempt.endsAt);
    const isTimeUp = secondsLeft === 0;
    const last = questions.length - 1;
    // After a reload, continue at the first open question.
    const [step, setStep] = useState(() => {
        const open = questions.findIndex(({ id }) => answers[id] === undefined);
        return open === -1 ? last : open;
    });
    const [moved, setMoved] = useState(false);
    const [asking, setAsking] = useState(false);
    const question = questions[step];
    const unanswered = questions.filter(({ id }) => answers[id] === undefined).length;

    const { mutate: handIn } = finish;
    useEffect(() => {
        if (isTimeUp) handIn();
    }, [isTimeUp, handIn]);

    const goTo = (next: number) => {
        setMoved(true);
        setStep(next);
        window.scrollTo(0, 0);
    };
    const onFinish = () => (unanswered ? setAsking(true) : handIn());

    if (isTimeUp) {
        return (
            <div role="status" className="space-y-4 py-16 text-center">
                <h1 className="text-4xl font-extrabold tracking-tight">Time's up</h1>
                {finish.error ? (
                    <div className="mx-auto max-w-md space-y-4 text-left"><FormError error={finish.error} /><Button className="w-full" size="lg" onClick={() => handIn()}>See my result</Button></div>
                ) : <p className="flex items-center justify-center gap-2"><Spinner /> Counting your score…</p>}
            </div>
        );
    }
    return (
        <div>
            <header className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                    <h1 className="truncate font-bold">{quizTitle}</h1>
                    <p className="text-sm text-muted-foreground" aria-live="polite">Question {step + 1} of {questions.length}</p>
                </div>
                {secondsLeft !== null && <Clock seconds={secondsLeft} />}
                <Button variant="outline" disabled={finish.isPending} onClick={onFinish}>Finish</Button>
            </header>
            <nav aria-label="Questions" className="mb-6 lg:mb-12">
                <ol className="flex gap-1">
                    {questions.map(({ id }, i) => {
                        const chosen = answers[id];
                        return (
                            <li key={id} className="flex-1">
                                <button
                                    type="button"
                                    aria-label={`Question ${i + 1}, ${chosen === undefined ? 'no answer' : `answered ${LETTERS[chosen]}`}`}
                                    aria-current={step === i ? 'step' : undefined}
                                    onClick={() => goTo(i)}
                                    className="flex h-11 w-full items-center rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
                                >
                                    <span className={cn('h-1.5 w-full rounded-full', step === i ? 'bg-signal' : chosen === undefined ? 'bg-border' : 'bg-foreground')} />
                                </button>
                            </li>
                        );
                    })}
                </ol>
            </nav>
            {/* The key starts each question fresh, with its hint closed. */}
            <QuestionView key={question.id} attemptId={attempt.id} question={question} chosen={answers[question.id]} onChoose={(option) => choose(question.id, option)} focusOnOpen={moved} />
            <div className="mt-6 space-y-3 empty:hidden">
                {notSaved && <p role="status" className="flex items-center gap-2 text-sm font-medium text-signal"><CloudOff className="size-4 shrink-0" aria-hidden /> Your last answer isn't saved yet. We keep trying.</p>}
                {!asking && finish.error && <FormError error={finish.error} />}
            </div>
            <div className="flex justify-between gap-3 border-t bg-background p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-20 lg:mt-10 lg:ml-auto lg:w-[calc((100%-4rem)/2.1)] lg:border-0 lg:p-0">
                <Button variant="outline" size="lg" className="px-6 max-lg:flex-1" disabled={step === 0 || finish.isPending} onClick={() => goTo(step - 1)}>Back</Button>
                {step < last ? (
                    <Button size="lg" className="px-8 max-lg:flex-1" onClick={() => goTo(step + 1)}>{answers[question.id] === undefined ? 'Skip' : 'Next'}</Button>
                ) : (
                    <Button size="lg" className="px-8 max-lg:flex-1" disabled={finish.isPending} onClick={onFinish}>{finish.isPending && <Spinner />} See my result</Button>
                )}
            </div>
            {asking && (
                <ConfirmationDialog
                    title="Finish already?"
                    message={`${plural(unanswered, 'question')} without an answer will count as wrong.`}
                    confirmText="Finish now"
                    mutation={finish}
                    variables={undefined}
                    onClose={() => setAsking(false)}
                />
            )}
        </div>
    );
}
