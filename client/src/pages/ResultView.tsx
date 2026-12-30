import { useEffect } from 'react';
import { Check, Minus, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar } from '@/components/bar';
import { RichText } from '@/components/rich-text';
import { Button } from '@/components/ui/button';
import { LETTERS, optionState } from '@/lib/answers';
import { formatDuration, formatTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { FinishedAttempt, QuestionResult } from '@/types';

function comment(share: number): string {
    if (share === 1) return 'Every answer is right.';
    if (share >= 0.7) return 'You know this well. See what you missed below.';
    if (share >= 0.4) return 'You know some of this. The explanations below fill the gaps.';
    return 'Read the explanations below, then try again.';
}

function verdict({ chosenIndex, correctIndex }: QuestionResult) {
    if (chosenIndex === null) return { label: 'Skipped', icon: Minus, color: 'text-muted-foreground' };
    if (chosenIndex === correctIndex) return { label: 'Correct', icon: Check, color: 'text-correct' };
    return { label: 'Wrong', icon: X, color: 'text-signal' };
}

const OPTION_STYLES = {
    open: { style: 'border-border text-muted-foreground', note: '' },
    right: { style: 'border-correct font-semibold', note: 'Your answer' },
    wrong: { style: 'border-signal', note: 'Your answer' },
    missed: { style: 'border-correct font-semibold', note: 'Correct answer' },
};

function QuestionReview({ result, number }: { result: QuestionResult; number: number }) {
    const { label, icon: Icon, color } = verdict(result);
    return (
        <li className="border-t py-8 first:border-t-0 first:pt-0">
            <p className={cn('mb-1 flex items-center gap-1.5 font-semibold', color)}><Icon className="size-4" aria-hidden /> {label}</p>
            <h3 className="mb-4 text-xl leading-snug font-bold wrap-anywhere">{number}. <RichText text={result.text} /></h3>
            <ul className="space-y-1.5">
                {result.options.map((option, i) => {
                    const { style, note } = OPTION_STYLES[optionState(i, result.chosenIndex, result.correctIndex)];
                    return (
                        <li key={i} className={cn('flex flex-wrap items-center gap-x-3 rounded-lg border px-3.5 py-2.5', style)}>
                            <span aria-hidden className="w-4 font-bold opacity-60">{LETTERS[i]}</span>
                            <span className="min-w-0 flex-1 wrap-anywhere"><RichText text={option} /></span>
                            {note && <span className="text-sm font-medium max-sm:w-full max-sm:pl-7">{note}</span>}
                        </li>
                    );
                })}
            </ul>
            <p className="mt-4 max-w-[65ch] wrap-anywhere"><RichText text={result.explanation} /></p>
            {result.excerpt && (
                <figure className="mt-4 max-w-[65ch] rounded-lg bg-muted p-4">
                    <figcaption className="mb-1 text-sm font-semibold">From your notes</figcaption>
                    <blockquote className="wrap-anywhere">{result.excerpt}</blockquote>
                </figure>
            )}
        </li>
    );
}

/** How the score is spread over the topics of this quiz. */
function countTopics(results: QuestionResult[]) {
    const topics = new Map<string, { correct: number; total: number }>();
    for (const { topic, chosenIndex, correctIndex } of results) {
        const { correct, total } = topics.get(topic) ?? { correct: 0, total: 0 };
        topics.set(topic, { correct: correct + Number(chosenIndex === correctIndex), total: total + 1 });
    }
    return [...topics].map(([name, count]) => ({ name, ...count }));
}

export function ResultView({ attempt }: { attempt: FinishedAttempt }) {
    const { quizTitle, score, total, seconds, finishedAt, quizId, shareCode, results } = attempt;
    useEffect(() => {
        window.scrollTo(0, 0);
    }, []);
    return (
        <div className="grid gap-10 lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16">
            <section className="lg:sticky lg:top-8 lg:self-start">
                <h1 className="font-semibold wrap-anywhere">{quizTitle}</h1>
                <p className="text-6xl font-extrabold tracking-tight">{score} of {total}</p>
                <p className="mt-2">{comment(score / total)}</p>
                <p className="mt-1 text-sm text-muted-foreground">It took {formatDuration(seconds)}, on {formatTime(finishedAt)}.</p>
                <h2 className="mt-6 mb-3 font-bold">By topic</h2>
                <ul className="space-y-3">
                    {countTopics(results).map((topic) => (
                        <li key={topic.name}>
                            <p className="mb-1.5 flex justify-between gap-3 text-sm"><span className="wrap-anywhere">{topic.name}</span><span className="shrink-0 tabular-nums">{topic.correct} of {topic.total}</span></p>
                            <Bar share={topic.correct / topic.total} isWeak={topic.correct / topic.total < 0.5} />
                        </li>
                    ))}
                </ul>
                <div className="mt-6 flex flex-wrap gap-2">
                    <Button asChild><Link to={shareCode ? `/s/${shareCode}` : `/quizzes/${quizId}`}>{shareCode ? 'See the leaderboard' : 'Take it again'}</Link></Button>
                    <Button variant="outline" asChild><Link to="/progress">Your progress</Link></Button>
                </div>
            </section>
            <section aria-label="Your answers">
                <ol>{results.map((result, i) => <QuestionReview key={result.questionId} result={result} number={i + 1} />)}</ol>
            </section>
        </div>
    );
}
