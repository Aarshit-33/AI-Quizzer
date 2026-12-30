import type { FallbackProps } from 'react-error-boundary';
import { CloudOff, TriangleAlert } from 'lucide-react';
import { EmptyState } from '@/components/states';
import { Button } from '@/components/ui/button';
import { ScreenLoadError } from '@/lib/lazy-page';

export function CrashScreen({ error, notReachable }: Partial<Pick<FallbackProps, 'error'>> & { notReachable?: boolean }) {
    const text = notReachable || error instanceof ScreenLoadError
        ? { icon: CloudOff, title: "This screen couldn't load", description: "AI Quizzer can't be reached right now. Check your internet connection, then reload." }
        : { icon: TriangleAlert, title: 'This screen stopped working', description: 'Your data is safe. Reload the page to continue.' };
    return (
        <div role="alert" className="mx-auto max-w-lg py-10">
            <EmptyState {...text}>
                <Button onClick={() => window.location.reload()}>Reload</Button>
            </EmptyState>
        </div>
    );
}
