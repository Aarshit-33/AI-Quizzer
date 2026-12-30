import { Link } from 'react-router-dom';
import { formatTime, percent } from '@/lib/format';
import type { Progress } from '@/types';

/** The score of the latest quizzes, oldest first. Each point leads to its result. */
export function ScoreChart({ history }: { history: Progress['history'] }) {
    const x = (i: number) => ((i + 0.5) / history.length) * 100;
    return (
        <figure>
            <div className="flex gap-3">
                <div aria-hidden className="flex h-52 flex-col justify-between text-right text-xs text-muted-foreground tabular-nums *:-my-2"><span>100%</span><span>50%</span><span>0%</span></div>
                <div className="relative h-52 flex-1">
                    <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
                        {[0, 50, 100].map((y) => <line key={y} x1="0" x2="100" y1={y} y2={y} className="stroke-border" vectorEffect="non-scaling-stroke" />)}
                        <polyline points={history.map(({ share }, i) => `${x(i)},${100 - share * 100}`).join(' ')} fill="none" className="stroke-foreground" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    </svg>
                    <ol className="absolute inset-0 flex">
                        {history.map(({ id, quizTitle, finishedAt, share }, i) => (
                            <li key={id} className="group relative flex-1">
                                <Link to={`/attempts/${id}`} aria-label={`${quizTitle}, ${percent(share)}, ${formatTime(finishedAt)}`} className="absolute inset-0 outline-none hover:bg-foreground/5 focus-visible:bg-foreground/10">
                                    <span className="absolute left-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground ring-2 ring-background group-hover:size-3.5" style={{ top: `${100 - share * 100}%` }} />
                                </Link>
                                {/* It opens towards the middle, so it stays on the screen. */}
                                <span aria-hidden className={`pointer-events-none absolute top-2 z-10 hidden w-44 rounded-md bg-foreground p-2.5 text-sm text-background group-focus-within:block group-hover:block ${i < history.length / 2 ? 'left-full' : 'right-full'}`}>
                                    <b className="block">{percent(share)}</b> {quizTitle}<span className="block opacity-70">{formatTime(finishedAt)}</span>
                                </span>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
            <figcaption className="mt-4 flex justify-between pl-12 text-sm text-muted-foreground"><span>{formatTime(history[0].finishedAt)}</span><span>{formatTime(history[history.length - 1].finishedAt)}</span></figcaption>
        </figure>
    );
}
