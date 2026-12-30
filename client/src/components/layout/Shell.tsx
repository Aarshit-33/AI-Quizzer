import { Suspense, useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { ErrorBoundary } from 'react-error-boundary';
import { WifiOff } from 'lucide-react';
import { useUser } from '@/auth-context';
import { CrashScreen } from '@/components/crash-screen';
import { ListSkeleton } from '@/components/states';
import { useOnline } from '@/hooks/use-online';
import { displayName } from '@/lib/format';
import { cn } from '@/lib/utils';
import { LogoutButton } from './LogoutButton';

const NAV_ITEMS = [{ name: 'Quizzes', href: '/' }, { name: 'Progress', href: '/progress' }];

export default function Shell() {
    const { username, isGuest } = useUser();
    const online = useOnline();
    const { pathname } = useLocation();

    useEffect(() => {
        // The braces matter: newer browsers return a promise here, and React would treat it as a clean-up function.
        window.scrollTo(0, 0);
    }, [pathname]);

    return (
        <div className="min-h-dvh">
            <a href="#main" className="sr-only z-50 rounded-lg bg-card p-3 focus:not-sr-only focus:fixed focus:top-2 focus:left-2">Skip to content</a>
            <header className="mx-auto flex h-16 max-w-5xl items-center gap-1 px-4 sm:gap-2 sm:px-6">
                <Link to="/" className="mr-auto flex min-h-11 items-center gap-2.5 text-lg font-extrabold tracking-tight">
                    <img src="/favicon.svg" alt="" className="size-8" /> <span className="whitespace-nowrap max-[24rem]:sr-only">AI Quizzer</span>
                </Link>
                <nav aria-label="Main" className="flex">
                    {NAV_ITEMS.map(({ name, href }) => (
                        <NavLink
                            key={href}
                            to={href}
                            end={href === '/'}
                            className={({ isActive }) => cn('flex min-h-11 items-center px-2.5 font-medium underline-offset-8 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 sm:px-3', isActive && 'underline decoration-2')}
                        >
                            {name}
                        </NavLink>
                    ))}
                </nav>
                <span className="max-w-40 truncate pl-3 text-sm text-muted-foreground max-sm:hidden">{isGuest ? displayName(username) : username}</span>
                <LogoutButton />
            </header>
            {!online && (
                <p role="status" className="sticky top-0 z-10 flex items-center justify-center gap-2 bg-foreground px-4 py-2 text-sm text-background">
                    <WifiOff className="size-4" aria-hidden /> You're offline.
                </p>
            )}
            <main id="main" tabIndex={-1} className="mx-auto max-w-5xl px-4 pt-4 pb-28 outline-none sm:px-6 lg:pt-8 lg:pb-16">
                {/* If one screen crashes, the menu still works. */}
                <ErrorBoundary FallbackComponent={CrashScreen} resetKeys={[pathname]}>
                    <Suspense fallback={<ListSkeleton />}>
                        <Outlet />
                    </Suspense>
                </ErrorBoundary>
            </main>
        </div>
    );
}
