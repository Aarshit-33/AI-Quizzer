import type { ReactNode } from 'react';
import { CircleAlert } from 'lucide-react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { describeError } from '@/lib/errors';

export function FormError({ error }: { error: unknown }) {
    if (!error) return null;
    return (
        <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{describeError(error).message}</AlertDescription>
        </Alert>
    );
}

export function SubmitButton({ pending, disabled, children }: { pending: boolean; disabled?: boolean; children: ReactNode }) {
    return (
        <Button type="submit" size="lg" className="w-full" disabled={pending || disabled}>
            {pending && <Spinner />}
            {children}
        </Button>
    );
}
