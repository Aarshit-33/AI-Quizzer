import type { ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { SampleQuestion } from '@/components/sample-question';

/** What the app does and a question to try, next to the form. On phones the form comes before the question. */
export function AuthLayout({ title, footer, children }: { title: string; footer: ReactNode; children: ReactNode }) {
    const from = (useLocation().state as { from?: string } | null)?.from;
    const isInvited = from?.startsWith('/s/');
    return (
        <main className="mx-auto grid min-h-dvh max-w-5xl content-center gap-10 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-x-20">
            <header>
                <p className="mb-8 flex items-center gap-2.5 text-lg font-extrabold tracking-tight"><img src="/favicon.svg" alt="" className="size-8" /> AI Quizzer</p>
                <h1 className="text-4xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl">{isInvited ? 'Someone shared a quiz with you' : 'Turn your notes into a quiz'}</h1>
                <p className="mt-4 max-w-md text-lg text-pretty">
                    {isInvited
                        ? 'Log in to take it, or try it without an account. Your first score goes on the leaderboard.'
                        : 'Type a topic, paste your notes or add a PDF. Test yourself against the clock, see which topics are weak, and share quizzes with friends.'}
                </p>
            </header>
            <section className="lg:row-span-2 lg:self-center">
                <h2 className="mb-4 text-2xl font-bold">{title}</h2>
                {children}
                <p className="mt-2 text-sm [&_a]:inline-block [&_a]:py-3 [&_a]:font-semibold [&_a]:underline [&_a]:underline-offset-4">{footer}</p>
            </section>
            {!isInvited && <SampleQuestion />}
        </main>
    );
}
