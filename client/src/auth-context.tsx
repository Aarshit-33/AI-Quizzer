import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { CrashScreen } from '@/components/crash-screen';
import { Spinner } from '@/components/ui/spinner';
import { api, isStatus, refreshSession, setAccessToken, setSessionExpiredHandler } from '@/lib/api';
import type { LoginResult } from '@/lib/api';
import type { User } from '@/types';

/** The id of the logged-in user. It only says that a session cookie should exist, so new visitors skip a useless request. */
const SIGNED_IN = 'signedInAs';

interface AuthContextType {
    user: User | null;
    /** Why the last session ended, so the login page can explain it and return to the same screen. */
    endedBy: 'logout' | 'expired' | null;
    login: (result: LoginResult) => void;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const queryClient = useQueryClient();
    const [user, setUser] = useState<User | null>(null);
    const [endedBy, setEndedBy] = useState<AuthContextType['endedBy']>(null);
    const [start, setStart] = useState<'loading' | 'ready' | 'failed'>(() => (localStorage.getItem(SIGNED_IN) ? 'loading' : 'ready'));

    const end = useCallback((reason: 'logout' | 'expired') => {
        localStorage.removeItem(SIGNED_IN);
        setAccessToken(null);
        // Otherwise the next person to log in here would briefly see this user's data.
        queryClient.clear();
        setEndedBy(reason);
        setUser(null);
    }, [queryClient]);

    useEffect(() => {
        if (start !== 'loading') return;
        refreshSession().then(
            (restored) => {
                setUser(restored);
                setStart('ready');
            },
            (error: unknown) => {
                // No connection doesn't mean logged out.
                if (!isStatus(error, 401)) return setStart('failed');
                end('expired');
                setStart('ready');
            },
        );
    }, [start, end]);

    useEffect(() => {
        setSessionExpiredHandler(() => end('expired'));
        // Logging out or switching accounts in another tab also applies here.
        const onStorage = ({ key, newValue }: StorageEvent) => {
            if (key !== SIGNED_IN && key !== null) return;
            if (newValue) window.location.reload();
            else end('logout');
        };
        window.addEventListener('storage', onStorage);
        return () => window.removeEventListener('storage', onStorage);
    }, [end]);

    const login = ({ accessToken, user: newUser }: LoginResult) => {
        queryClient.clear();
        setAccessToken(accessToken);
        localStorage.setItem(SIGNED_IN, newUser.id);
        setEndedBy(null);
        setUser(newUser);
    };

    const logout = async () => {
        // First on the server. If that fails, the cookie would still open the account.
        await api.post('/auth/logout');
        end('logout');
    };

    if (start === 'loading') return <div role="status" className="flex min-h-dvh items-center justify-center"><Spinner className="size-8 text-primary" /></div>;
    if (start === 'failed') return <CrashScreen notReachable />;
    return <AuthContext.Provider value={{ user, endedBy, login, logout }}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) throw new Error('useAuth must be used within an AuthProvider');
    return context;
}

/** The logged-in user, for screens that can't be opened without one. */
// eslint-disable-next-line react-refresh/only-export-components
export function useUser(): User {
    const { user } = useAuth();
    if (!user) throw new Error('This screen needs a logged-in user');
    return user;
}
