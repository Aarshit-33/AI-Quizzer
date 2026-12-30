import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Answers, Attempt, AttemptCard, Difficulty, FinishedAttempt, OpenAttempt, Progress, QuizCard, QuizDetails, QuizListItem } from '@/types';

const PAGE_SIZE = 20;
const get = async <T>(url: string, params?: object) => (await api.get<T>(url, { params })).data;

export function useQuizzes() {
    return useQuery({ queryKey: ['quizzes'], queryFn: () => get<{ quizzes: QuizListItem[]; aiUsesLeft: number }>('/quizzes') });
}

/** A quiz is at /quizzes/:id for its owner and at /shared/:code for everyone else. */
export function useQuizDetails(path: string) {
    return useQuery({ queryKey: ['quizzes', path], queryFn: () => get<QuizDetails>(path) });
}

export type NewQuiz = { difficulty: Difficulty; count: number; minutes: number | null } & ({ topic: string } | { text: string; focus?: string } | { pdf: string; focus?: string });

// The AI needs a while, above all for long notes.
const askAi = async (url: string, body: object) => (await api.post<QuizCard>(url, body, { timeout: 110_000 })).data;

export function useCreateQuiz() {
    return useMutation({ mutationFn: (quiz: NewQuiz) => askAi('topic' in quiz ? '/quizzes/from-topic' : '/quizzes/from-notes', quiz) });
}

export function useCreateProgressTest() {
    return useMutation({ mutationFn: (topic: string) => askAi('/quizzes/practice', { topic }) });
}

export function useDeleteQuiz() {
    return useMutation({ mutationFn: (id: string) => api.delete(`/quizzes/${id}`) });
}

export function useShareQuiz(id: string) {
    return useMutation({ mutationFn: () => api.post(`/quizzes/${id}/share`) });
}

export function useStopSharing(id: string) {
    return useMutation({ mutationFn: () => api.delete(`/quizzes/${id}/share`) });
}

type AttemptResponse = FinishedAttempt | (Omit<OpenAttempt, 'endsAt'> & { msLeft: number | null });

/** The server sends the time that is left, not the time of day, because the clock of this device may be wrong. */
const toAttempt = (data: AttemptResponse): Attempt => (data.status === 'DONE' ? data : { ...data, endsAt: data.msLeft === null ? null : Date.now() + data.msLeft });

/** Starts the quiz, or continues it if it was started before. */
export function useStartQuiz(path: string) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => toAttempt((await api.post<AttemptResponse>(`${path}/attempts`)).data),
        onSuccess: (attempt) => queryClient.setQueryData(['attempts', attempt.id], attempt),
    });
}

export function useAttempt(id: string) {
    return useQuery({
        queryKey: ['attempts', id],
        queryFn: async () => toAttempt(await get<AttemptResponse>(`/attempts/${id}`)),
        staleTime: ({ state }) => (state.data?.status === 'DONE' ? Infinity : 0),
    });
}

// Not a mutation, because those reload everything on screen, and this happens after every answer.
export const saveAnswers = (attemptId: string, answers: Answers) => api.put(`/attempts/${attemptId}/answers`, { answers });

/** Sends the answers that are still waiting first, so none is lost. */
export function useFinishAttempt(id: string, saveWaiting: () => Promise<void>) {
    const queryClient = useQueryClient();
    return useMutation({
        mutationFn: async () => {
            await saveWaiting();
            return toAttempt((await api.post<AttemptResponse>(`/attempts/${id}/finish`)).data);
        },
        onSuccess: (attempt) => queryClient.setQueryData(['attempts', id], attempt),
    });
}

/** Loaded only when the user asks for it. */
export function useHint(attemptId: string, questionId: string, enabled: boolean) {
    return useQuery({
        queryKey: ['hint', questionId],
        queryFn: () => get<{ hint: string }>(`/attempts/${attemptId}/questions/${questionId}/hint`),
        enabled,
        staleTime: Infinity,
    });
}

export function useAttempts() {
    return useInfiniteQuery({
        queryKey: ['attempts'],
        queryFn: ({ pageParam }) => get<AttemptCard[]>('/attempts', { limit: PAGE_SIZE, before: pageParam }),
        initialPageParam: undefined as string | undefined,
        getNextPageParam: (page) => (page.length === PAGE_SIZE ? page[page.length - 1].finishedAt : undefined),
    });
}

export function useProgress() {
    return useQuery({ queryKey: ['progress'], queryFn: () => get<Progress>('/progress') });
}
