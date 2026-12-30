import { Link } from 'react-router-dom';
import { percent, plural } from '@/lib/format';
import type { Progress } from '@/types';

/** The most important numbers in one line. The topic that needs work leads to the progress page. */
export function StatStrip({ progress: { averageScore, quizzesTaken, topics } }: { progress: Progress }) {
    const mastered = topics.filter(({ status }) => status === 'MASTERED').length;
    const weakest = topics.find(({ status }) => status === 'WEAK');
    const stats = [
        { label: 'average score', value: percent(averageScore ?? 0) },
        { label: quizzesTaken === 1 ? 'quiz taken' : 'quizzes taken', value: quizzesTaken },
        { label: `of ${plural(topics.length, 'topic')} mastered`, value: mastered },
        weakest
            ? { label: 'needs work', value: <Link to="/progress" className="-my-2 inline-block py-2 text-signal underline-offset-4 hover:underline">{weakest.name}</Link> }
            : { label: 'needs work', value: 'Nothing' },
    ];
    return (
        <dl className="grid grid-cols-2 border-y sm:grid-cols-4">
            {stats.map(({ label, value }) => (
                <div key={label} className="flex min-w-0 flex-col-reverse justify-end border-border py-4 pr-3 even:border-l even:pl-4 max-sm:nth-[n+3]:border-t sm:not-first:border-l sm:not-first:pl-5">
                    <dt className="text-sm text-muted-foreground">{label}</dt>
                    <dd className="text-2xl leading-tight font-bold tracking-tight wrap-break-word sm:text-[1.75rem]">{value}</dd>
                </div>
            ))}
        </dl>
    );
}
