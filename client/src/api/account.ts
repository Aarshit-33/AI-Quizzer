import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { LoginResult } from '@/lib/api';

interface Credentials {
    username: string;
    password: string;
}

export function useLogin() {
    return useMutation({ mutationFn: async (data: Credentials) => (await api.post<LoginResult>('/auth/login', data)).data });
}

export function useSignup() {
    return useMutation({ mutationFn: async (data: Credentials) => (await api.post<LoginResult>('/auth/signup', data)).data });
}

export function useGuestLogin() {
    return useMutation({ mutationFn: async () => (await api.post<LoginResult>('/auth/guest')).data });
}
