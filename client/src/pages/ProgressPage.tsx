import type { ReactNode } from 'react';
import { ChartLine, ChevronRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useAttempts, useCreateProgressTest, useProgress } from '@/api/quizzes';
import { Bar } from '@/components/bar';
import { PageHeader } from '@/components/page-header';
import { ScoreChart } from '@/components/score-chart';
import { StatStrip } from '@/components/stat-strip';
import { EmptyState, QueryView } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { describeError } from '@/lib/errors';
import { formatTime } from '@/lib/format';
import type { Topic, TopicStatus } from '@/types';

const GROUPS: { status: TopicStatus; title: string; text: string }[] = [
    { status: 'WEAK', title: 'Needs work', text: 'Fewer than half of your latest answers are right.' },
    { status: 'LEARNING', title: 'Learning', text: 'A topic is mastered when 8 of your last 10 answers are right. It takes at least 5 answers.' },
    { status: 'MASTERED', title: 'Mastered', text: 'A progress test on these gets harder questions.' },
];

function Section({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
    return (
        <section>
            <h2 className="text-xl font-bold">{title}</h2>
            {text && <p className="text-sm text-muted-foreground">{text}</p>}
            <div className="mt-3">{children}</div>
        </section>
    );
}

function Topics({ topics }: { topics: Topic[] }) {
    const navigate = useNavigate();
    const test = useCreateProgressTest();
    const start = (topic: string) => test.mutate(topic, {
        onSuccess: ({ id }) => navigate(`/quizzes/${id}`),
        onError: (error) => toast.error(describeError(error).message, { duration: 6000 }),
    });
    return GROUPS.map(({ status, title, text }) => {
        const group = topics.filter((topic) => topic.status === status);
        return group.length > 0 && (
            <Section key={status} title={`${title} (${group.length})`} text={text}>
                <ul className="divide-y border-y">
                    {group.map(({ name, correct, answered }) => (
                        <li key={name} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-2 py-3 sm:grid-cols-[minmax(0,1fr)_14rem_auto]">
                            <h3 className="text-lg leading-snug font-semibold wrap-anywhere">{name}</h3>
                            <div className="max-sm:row-start-2">
                                <p className="mb-1.5 text-sm text-muted-foreground">{correct} of {answered} right</p>
                                <Bar share={correct / answered} isWeak={status === 'WEAK'} />
                            </div>
                            <Button variant={status === 'WEAK' ? 'default' : 'outline'} className="max-sm:row-span-2" aria-label={`Take a progress test on ${name}`} disabled={test.isPending} onClick={() => start(name)}>
                                {test.isPending && test.variables === name ? <><Spinner /> Writing…</> : 'Test me'}
                            </Button>
                        </li>
                    ))}
                </ul>
            </Section>
        );
    });
}

function Results() {
    const query = useAttempts();
    return (
        <Section title="All results">
            <QueryView query={query} data={query.data?.pages.flat()}>
                {(attempts) => (
                    <>
                        <ul className="divide-y border-y">
                            {attempts.map((attempt) => (
                                <li key={attempt.id}>
                                    <Link to={`/attempts/${attempt.id}`} className="flex min-h-16 items-center gap-3 py-3 outline-none hover:bg-muted focus-visible:bg-muted">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold wrap-anywhere">{attempt.quizTitle}</p>
                                            <p className="text-sm text-muted-foreground">{formatTime(attempt.finishedAt)}</p>
                                        </div>
                                        <p className="font-semibold tabular-nums">{attempt.score} of {attempt.total}</p>
                                        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                        {query.hasNextPage && (
                            <div className="flex justify-center py-4">
                                <Button variant="outline" onClick={() => query.fetchNextPage()} disabled={query.isFetchingNextPage}>
                                    {query.isFetchingNextPage && <Spinner />} {query.isFetchNextPageError ? 'Try again' : 'Load more'}
                                </Button>
                            </div>
                        )}
                    </>
                )}
            </QueryView>
        </Section>
    );
}

export default function ProgressPage() {
    const query = useProgress();
    return (
        <>
            <PageHeader title="Progress" />
            <QueryView query={query} data={query.data}>
                {(progress) => progress.quizzesTaken === 0 ? (
                    <EmptyState icon={ChartLine} title="Nothing to show yet" description="Take a quiz. After that you see here which topics you know and which need work.">
                        <Button asChild><Link to="/">Choose a quiz</Link></Button>
                    </EmptyState>
                ) : (
                    <div className="space-y-12">
                        <StatStrip progress={progress} />
                        {progress.history.length > 1 && <Section title={`Your last ${progress.history.length} scores`}><div className="pt-3"><ScoreChart history={progress.history} /></div></Section>}
                        <Topics topics={progress.topics} />
                        <Results />
                    </div>
                )}
            </QueryView>
        </>
    );
}
