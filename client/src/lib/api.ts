import axios from 'axios';
import type { InternalAxiosRequestConfig } from 'axios';
import type { User } from '@/types';

export interface LoginResult {
    accessToken: string;
    user: User;
}

// Only in memory, so no other script can find it in the browser's storage. After a reload the protected cookie gets a new one.
let accessToken: string | null = null;
export function setAccessToken(token: string | null) {
    accessToken = token;
}

export const api = axios.create({ baseURL: '/api', timeout: 15_000 });

let onSessionExpired = () => {};
export function setSessionExpiredHandler(handler: () => void) {
    onSessionExpired = handler;
}

let refreshing: Promise<User> | null = null;

/** Gets a new access token with the cookie. Screens that ask at the same time share one request. */
export function refreshSession(): Promise<User> {
    refreshing ??= axios.post<LoginResult>('/api/auth/refresh', undefined, { timeout: 15_000 })
        .then(({ data }) => {
            setAccessToken(data.accessToken);
            return data.user;
        })
        .finally(() => {
            refreshing = null;
        });
    return refreshing;
}

export const isStatus = (error: unknown, status: number) => axios.isAxiosError(error) && error.response?.status === status;

api.interceptors.request.use((config) => {
    if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
    return config;
});

api.interceptors.response.use(undefined, async (error: unknown) => {
    const config = axios.isAxiosError(error) ? (error.config as (InternalAxiosRequestConfig & { isRetry?: boolean }) | undefined) : undefined;
    // On the login screen 401 means a wrong password.
    if (!isStatus(error, 401) || !config || config.isRetry || config.url?.startsWith('/auth/')) throw error;
    // The access token lives for 15 minutes. Get a new one and repeat the request, so nobody notices.
    try {
        await refreshSession();
    } catch (refreshError) {
        if (isStatus(refreshError, 401)) onSessionExpired();
        throw refreshError;
    }
    return api({ ...config, isRetry: true } as InternalAxiosRequestConfig);
});
