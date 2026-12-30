import axios from 'axios';

export interface ErrorInfo {
    title: string;
    message: string;
    /** False when trying the same thing again can't help. */
    canRetry: boolean;
}

function serverMessage(data: unknown): string | null {
    const { message, request_id } = (data ?? {}) as { message?: unknown; request_id?: unknown };
    // Answers with a request id come from the gateway itself. They are written for developers.
    return typeof message === 'string' && message && !request_id ? message : null;
}

/** Turns any failed request into words the user can act on. */
export function describeError(error: unknown): ErrorInfo {
    if (!axios.isAxiosError(error)) {
        return { title: 'Something went wrong', message: 'Please try again.', canRetry: true };
    }
    if (!error.response) {
        return navigator.onLine
            ? { title: "Can't reach AI Quizzer", message: 'The server took too long or is not available. Please try again in a moment.', canRetry: true }
            : { title: "You're offline", message: 'Check your internet connection and try again.', canRetry: true };
    }

    const message = serverMessage(error.response.data);
    switch (error.response.status) {
        case 400:
        case 422:
            return { title: "Something isn't right", message: message ?? 'Some details are not valid. Check them and try again.', canRetry: false };
        case 401:
            return { title: 'Please log in', message: message ?? 'Your session has ended. Log in again to continue.', canRetry: false };
        case 403:
            return { title: 'No access', message: message ?? "You don't have access to this.", canRetry: false };
        case 404:
            return { title: 'Not found', message: message ?? 'It may have been deleted.', canRetry: false };
        case 409:
            return { title: 'Already taken', message: message ?? 'Please try something else.', canRetry: false };
        case 413:
            return { title: 'Too large', message: 'This is too large. The limit is 3 MB.', canRetry: false };
        case 429:
            return { title: 'Limit reached', message: message ?? 'Too many tries. Please wait a minute and try again.', canRetry: true };
        default:
            return { title: 'Something went wrong', message: message ?? 'The problem is on our side. Please try again in a moment.', canRetry: true };
    }
}
