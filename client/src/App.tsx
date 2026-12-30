import { BrowserRouter as Router, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from 'react-error-boundary';
import { AuthProvider, useAuth } from '@/auth-context';
import { CrashScreen } from '@/components/crash-screen';
import Shell from '@/components/layout/Shell';
import { Toaster } from '@/components/ui/sonner';
import { lazyPage } from '@/lib/lazy-page';
import { queryClient } from '@/lib/query-client';
import HomePage from '@/pages/HomePage';
import LoginPage from '@/pages/LoginPage';
import NotFoundPage from '@/pages/NotFoundPage';
import SignupPage from '@/pages/SignupPage';

// Loaded when first opened, so the app starts faster on a phone.
const QuizPage = lazyPage(() => import('@/pages/QuizPage'));
const AttemptPage = lazyPage(() => import('@/pages/AttemptPage'));
const ProgressPage = lazyPage(() => import('@/pages/ProgressPage'));

/** Sends visitors to the login page, and back to the same screen afterwards. */
function ProtectedRoute() {
    const { user, endedBy } = useAuth();
    const { pathname } = useLocation();
    if (user) return <Outlet />;
    return <Navigate to="/login" replace state={endedBy === 'logout' ? null : { from: pathname }} />;
}

/** Guests may open these too, because they can create a real account at any time. */
function LoggedOutRoute() {
    const { user } = useAuth();
    const from = (useLocation().state as { from?: string } | null)?.from;
    return user && !user.isGuest ? <Navigate to={from ?? '/'} replace /> : <Outlet />;
}

export default function App() {
    return (
        <ErrorBoundary FallbackComponent={CrashScreen}>
            <QueryClientProvider client={queryClient}>
                <AuthProvider>
                    <Router>
                        <Routes>
                            <Route element={<LoggedOutRoute />}>
                                <Route path="/login" element={<LoginPage />} />
                                <Route path="/signup" element={<SignupPage />} />
                            </Route>
                            <Route element={<ProtectedRoute />}>
                                <Route element={<Shell />}>
                                    <Route index element={<HomePage />} />
                                    <Route path="quizzes/:id" element={<QuizPage />} />
                                    {/* The link that people share. It is short on purpose. */}
                                    <Route path="s/:code" element={<QuizPage />} />
                                    <Route path="attempts/:id" element={<AttemptPage />} />
                                    <Route path="progress" element={<ProgressPage />} />
                                    <Route path="*" element={<NotFoundPage />} />
                                </Route>
                            </Route>
                        </Routes>
                    </Router>
                    <Toaster position="top-center" duration={2500} visibleToasts={1} />
                </AuthProvider>
            </QueryClientProvider>
        </ErrorBoundary>
    );
}
