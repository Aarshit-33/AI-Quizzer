import { useLocation, useNavigate } from 'react-router-dom';
import { useGuestLogin } from '@/api/account';
import { useAuth } from '@/auth-context';
import { FormError } from '@/components/form-parts';
import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

/** One tap to try everything. The account belongs to this visitor alone and is deleted after a day. */
export function GuestButton() {
    const { user, login } = useAuth();
    const enter = useGuestLogin();
    const navigate = useNavigate();
    const from = (useLocation().state as { from?: string } | null)?.from ?? '/';

    // A guest who comes back here keeps the same account.
    const onClick = () => (user ? navigate('/') : enter.mutate(undefined, {
        onSuccess: (result) => {
            login(result);
            navigate(from, { replace: true });
        },
    }));

    return (
        <div className="mb-4 space-y-3">
            <Button size="lg" variant="outline" className="w-full border-2" onClick={onClick} disabled={enter.isPending}>
                {enter.isPending && <Spinner />} {user ? 'Go on as a guest' : 'Try it without an account'}
            </Button>
            <FormError error={enter.error} />
            <p className="text-center text-sm text-muted-foreground">or use a username and password</p>
        </div>
    );
}
