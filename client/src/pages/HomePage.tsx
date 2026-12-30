import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Users } from 'lucide-react';
import { useDeleteQuiz, useProgress, useQuizzes } from '@/api/quizzes';
import { useUser } from '@/auth-context';
import { QuizMaker } from '@/components/quiz-maker';
import { RowMenu } from '@/components/row-menu';
import { StatStrip } from '@/components/stat-strip';
import { QueryView } from '@/components/states';
import ConfirmationDialog from '@/components/ui/ConfirmationDialog';
import { DIFFICULTY_LABELS, plural, SOURCE_LABELS } from '@/lib/format';
import type { QuizListItem } from '@/types';

function QuizRow({ quiz, menu }: { quiz: QuizListItem; menu?: ReactNode }) {
    const isNew = quiz.bestScore === null;
    return (
        <li className="relative flex min-h-16 items-center gap-3 py-3 focus-within:bg-muted hover:bg-muted">
            <div className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1fr)_5rem_8rem_6rem] md:items-center md:gap-4">
                <div className="min-w-0">
                    <h3 className="flex items-center gap-2 text-lg leading-snug font-semibold wrap-anywhere">
                        {/* The link covers the whole row, so a tap anywhere opens it. */}
                        <Link to={`/quizzes/${quiz.id}`} className="outline-none after:absolute after:inset-0">{quiz.title}</Link>
                        {quiz.isShared && <Users className="size-4 shrink-0" aria-label="Shared" />}
                    </h3>
                    <p className="text-sm text-muted-foreground max-md:hidden">{quiz.source === 'LIBRARY' ? quiz.topics.join(', ') : SOURCE_LABELS[quiz.source]}</p>
                </div>
                <p className="inline text-muted-foreground max-md:text-sm">{DIFFICULTY_LABELS[quiz.difficulty]}<span className="md:hidden">, </span></p>
                <p className="inline text-muted-foreground max-md:text-sm">{plural(quiz.questionCount, 'question')}{quiz.minutes && <><span className="md:hidden">, </span><br className="max-md:hidden" />{quiz.minutes} min</>}</p>
                <p className="font-semibold tabular-nums max-md:hidden">{isNew ? 'New' : `${quiz.bestScore} of ${quiz.questionCount}`}</p>
            </div>
            <p className="font-semibold tabular-nums md:hidden">{isNew ? 'New' : `${quiz.bestScore} of ${quiz.questionCount}`}</p>
            {menu ? <div className="relative -mr-2">{menu}</div> : <div className="size-9 max-md:hidden" />}
        </li>
    );
}

function QuizSection({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section>
            <h2 className="mb-2 text-xl font-bold">{title}</h2>
            <ul className="divide-y border-y">{children}</ul>
        </section>
    );
}

export default function HomePage() {
    const { isGuest } = useUser();
    const query = useQuizzes();
    // Only extra information. If it can't be loaded, the page works without it.
    const { data: progress } = useProgress();
    const remove = useDeleteQuiz();
    const [deleting, setDeleting] = useState<QuizListItem | null>(null);

    return (
        <div className="space-y-10">
            <div>
                <QuizMaker />
                {isGuest && (
                    <p className="mt-2 text-sm text-muted-foreground">
                        You're here as a guest, so everything is deleted after a day. <Link to="/signup" className="link text-foreground">Create an account</Link> to keep new quizzes.
                    </p>
                )}
            </div>
            {!!progress?.quizzesTaken && <StatStrip progress={progress} />}
            <QueryView query={query} data={query.data}>
                {({ quizzes }) => {
                    const own = quizzes.filter((quiz) => quiz.source !== 'LIBRARY');
                    return (
                        <>
                            {own.length > 0 && (
                                <QuizSection title="Your quizzes">
                                    {own.map((quiz) => (
                                        <QuizRow
                                            key={quiz.id}
                                            quiz={quiz}
                                            menu={<RowMenu label={`Actions for ${quiz.title}`} actions={[{ name: 'Delete', icon: <Trash2 />, onSelect: () => setDeleting(quiz), destructive: true }]} />}
                                        />
                                    ))}
                                </QuizSection>
                            )}
                            <QuizSection title={own.length ? 'Ready-made quizzes' : 'Or start with a ready-made quiz'}>
                                {quizzes.filter((quiz) => quiz.source === 'LIBRARY').map((quiz) => <QuizRow key={quiz.id} quiz={quiz} />)}
                            </QuizSection>
                        </>
                    );
                }}
            </QueryView>
            {deleting && (
                <ConfirmationDialog
                    title="Delete this quiz?"
                    message={`"${deleting.title}" will be deleted${deleting.isShared ? ', and its link stops working' : ''}. Your results stay.`}
                    confirmText="Delete"
                    destructive
                    successMessage="Quiz deleted"
                    mutation={remove}
                    variables={deleting.id}
                    onClose={() => setDeleting(null)}
                />
            )}
        </div>
    );
}
