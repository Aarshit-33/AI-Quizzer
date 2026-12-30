import axios from 'axios';
import { MutationCache, QueryClient } from '@tanstack/react-query';

export const queryClient: QueryClient = new QueryClient({
    mutationCache: new MutationCache({
        // A new quiz or result changes the lists, the best score and the AI uses left, so everything on screen is refreshed.
        // Also after an error, because the server may have saved it.
        onSettled: () => {
            void queryClient.invalidateQueries();
        },
    }),
    defaultOptions: {
        queries: {
            staleTime: 30_000,
            // Fail at once when offline, instead of showing a loading screen that never ends.
            networkMode: 'always',
            refetchOnReconnect: true,
            // Trying again can fix a lost connection or a busy server, but not a 403 or 404.
            retry: (failures, error) => {
                const status = axios.isAxiosError(error) ? error.response?.status : undefined;
                return failures < 1 && navigator.onLine && (status === undefined || status >= 500);
            },
        },
        // Never repeated automatically: that could use up a second AI quiz.
        mutations: { networkMode: 'always', retry: false },
    },
});
