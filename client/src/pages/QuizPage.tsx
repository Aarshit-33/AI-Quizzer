import { useRef, useState } from 'react';
import { Copy, Users } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { useQuizDetails, useShareQuiz, useStartQuiz, useStopSharing } from '@/api/quizzes';
import { useUser } from '@/auth-context';
import { Bar } from '@/components/bar';
import { FormError } from '@/components/form-parts';
import { RichText } from '@/components/rich-text';
import { QueryView } from '@/components/states';
import { Button } from '@/components/ui/button';
import ConfirmationDialog from '@/components/ui/ConfirmationDialog';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { DIFFICULTY_LABELS, displayName, formatClock, plural } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { LeaderboardRow, QuestionStat, QuizDetails } from '@/types';

function Leaderboard({ rows, total }: { rows: LeaderboardRow[]; total: number }) {
    return (
        <section>
            <h2 className="text-xl font-bold">Leaderboard</h2>
            <p className="text-sm text-muted-foreground">Everyone's first try. With the same score, the faster one wins.</p>
            {rows.length === 0 ? <p className="mt-3 border-y py-4">Nobody has finished this quiz yet.</p> : (
                <table className="mt-3 w-full border-y text-left tabular-nums">
                    <thead className="sr-only"><tr><th>Place</th><th>Name</th><th>Score</th><th>Time</th></tr></thead>
                    <tbody className="divide-y">
                        {rows.map((row, i) => (
                            <tr key={i} className={cn('*:py-3', row.isYou && 'bg-muted font-semibold')}>
                                <td className="w-10 pl-2 font-bold">{i + 1}</td>
                                <td className="wrap-anywhere">{displayName(row.name)}{row.isYou && ' (you)'}</td>
                                <td className="text-right whitespace-nowrap">{row.score} of {total}</td>
                                <td className="w-20 pr-2 text-right text-muted-foreground">{formatClock(row.seconds)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </section>
    );
}

function QuestionStats({ stats }: { stats: QuestionStat[] }) {
    const hardestFirst = [...stats].sort((a, b) => a.correct / a.people - b.correct / b.people);
    return (
        <section>
            <h2 className="text-xl font-bold">Hardest questions</h2>
            <p className="text-sm text-muted-foreground">Only you can see this.</p>
            <ol className="mt-3 divide-y border-y">
                {hardestFirst.map(({ text, people, correct }) => (
                    <li key={text} className="py-3">
                        <p className="font-medium wrap-anywhere"><RichText text={text} /></p>
                        <p className="mt-1 mb-1.5 text-sm text-muted-foreground">{correct} of {plural(people, 'person', 'people')} got it right</p>
                        <Bar share={correct / people} isWeak={correct / people < 0.5} />
                    </li>
                ))}
            </ol>
        </section>
    );
}

function SharePanel({ quiz }: { quiz: QuizDetails }) {
    const { isGuest } = useUser();
    const share = useShareQuiz(quiz.id);
    const stop = useStopSharing(quiz.id);
    const [stopping, setStopping] = useState(false);
    const input = useRef<HTMLInputElement>(null);

    if (!quiz.shareCode) {
        return (
            <section className="border-t pt-6">
                <h2 className="text-xl font-bold">Share this quiz</h2>
                <p className="mt-1 mb-4 max-w-prose">Send a link to friends. They can take the quiz with or without an account, and you see who did best and which questions were hard.{isGuest && ' Because you are a guest, the link works for one day at most.'}</p>
                <FormError error={share.error} />
                <Button variant="outline" size="lg" disabled={share.isPending} onClick={() => share.mutate()}>{share.isPending ? <Spinner /> : <Users aria-hidden />} Create a link</Button>
            </section>
        );
    }
    const link = `${window.location.origin}/s/${quiz.shareCode}`;
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(link);
            toast.success('Link copied');
        } catch {
            // Some browsers don't allow it. The link is then selected, ready to copy by hand.
            input.current?.select();
        }
    };
    return (
        <section className="border-t pt-6">
            <h2 className="text-xl font-bold">Anyone with this link can take the quiz</h2>
            <div className="mt-3 flex max-w-xl gap-2">
                <Input ref={input} readOnly value={link} aria-label="Link to this quiz" onFocus={(event) => event.target.select()} />
                <Button onClick={copy}><Copy aria-hidden /> Copy</Button>
            </div>
            <Button variant="link" className="mt-1 px-0 underline pointer-fine:px-0" onClick={() => setStopping(true)}>Stop sharing</Button>
            {stopping && (
                <ConfirmationDialog
                    title="Stop sharing?"
                    message="The link stops working for good. If you share the quiz again, it gets a new one."
                    confirmText="Stop sharing"
                    destructive
                    mutation={stop}
                    variables={undefined}
                    onClose={() => setStopping(false)}
                />
            )}
        </section>
    );
}

function QuizView({ quiz, path }: { quiz: QuizDetails; path: string }) {
    const navigate = useNavigate();
    const start = useStartQuiz(path);
    return (
        <div className="space-y-10">
            <header>
                {!quiz.isOwner && quiz.ownerName && <p className="mb-2 text-muted-foreground">Shared by {displayName(quiz.ownerName)}</p>}
                <h1 className="max-w-3xl text-4xl leading-[1.05] font-extrabold tracking-tight text-balance wrap-anywhere sm:text-5xl">{quiz.title}</h1>
                <p className="mt-4 text-lg">{plural(quiz.questionCount, 'question')}, {DIFFICULTY_LABELS[quiz.difficulty].toLowerCase()}, {quiz.minutes ? plural(quiz.minutes, 'minute') : 'no time limit'}</p>
                <p className="mt-1 max-w-prose text-muted-foreground">About {quiz.topics.join(', ')}</p>
                <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
                    <Button size="lg" className="px-8" disabled={start.isPending} onClick={() => start.mutate(undefined, { onSuccess: ({ id }) => navigate(`/attempts/${id}`) })}>
                        {start.isPending && <Spinner />} {quiz.isStarted ? 'Continue' : 'Start quiz'}
                    </Button>
                    {quiz.minutes && <p className="text-sm text-muted-foreground">{quiz.isStarted ? 'The clock is running.' : "The clock can't be paused once you start."}</p>}
                </div>
                <div className="mt-4 empty:hidden"><FormError error={start.error} /></div>
            </header>
            {quiz.isOwner && <SharePanel quiz={quiz} />}
            {quiz.shareCode && (
                <div className="grid gap-10 lg:grid-cols-2 lg:gap-14">
                    <Leaderboard rows={quiz.leaderboard} total={quiz.questionCount} />
                    {quiz.questionStats.length > 0 && <QuestionStats stats={quiz.questionStats} />}
                </div>
            )}
        </div>
    );
}

/** Everything about one quiz before it starts. Opened by its owner, or with a shared link. */
export default function QuizPage() {
    const { id, code } = useParams();
    const path = code ? `/shared/${code}` : `/quizzes/${id}`;
    const query = useQuizDetails(path);
    return <QueryView query={query} data={query.data}>{(quiz) => <QuizView quiz={quiz} path={path} />}</QueryView>;
}
