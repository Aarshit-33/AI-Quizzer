import { useEffect, useRef, useState } from 'react';
import { saveAnswers } from '@/api/quizzes';
import { isStatus } from '@/lib/api';
import type { Answers, OpenAttempt } from '@/types';

/** Shows a new answer at once and saves it in the background, one request at a time, so an older answer can never replace a newer one. */
export function useAnswers(attempt: OpenAttempt) {
    const [answers, setAnswers] = useState<Answers>(() => (
        Object.fromEntries(attempt.questions.flatMap(({ id, chosenIndex }) => (chosenIndex === null ? [] : [[id, chosenIndex]])))
    ));
    const [notSaved, setNotSaved] = useState(false);
    const waiting = useRef<Answers>({});
    const running = useRef<Promise<void> | null>(null);

    const saveAll = async () => {
        while (Object.keys(waiting.current).length) {
            const batch = waiting.current;
            waiting.current = {};
            try {
                await saveAnswers(attempt.id, batch);
            } catch (error) {
                // 409: the time is up or the quiz was finished in another window. Trying again can't help.
                if (isStatus(error, 409)) break;
                waiting.current = { ...batch, ...waiting.current };
                setNotSaved(true);
                throw error;
            }
        }
        setNotSaved(false);
    };
    const save = () => (running.current ??= saveAll().finally(() => {
        running.current = null;
    }));

    const choose = (questionId: string, option: number) => {
        setAnswers((before) => ({ ...before, [questionId]: option }));
        waiting.current[questionId] = option;
        save().catch(() => {});
    };

    const retry = useRef(save);
    useEffect(() => {
        retry.current = save;
    });
    useEffect(() => {
        if (!notSaved) return;
        const timer = setInterval(() => retry.current().catch(() => {}), 4000);
        return () => clearInterval(timer);
    }, [notSaved]);

    return { answers, choose, save, notSaved };
}
