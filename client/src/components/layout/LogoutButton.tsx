import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import ConfirmationDialog from '@/components/ui/ConfirmationDialog';
import { Spinner } from '@/components/ui/spinner';
import { useAuth, useUser } from '@/auth-context';
import { describeError } from '@/lib/errors';

export function LogoutButton() {
    const { logout } = useAuth();
    const { isGuest } = useUser();
    const [asking, setAsking] = useState(false);
    const leave = useMutation({ mutationFn: logout });

    return (
        <>
            <Button
                variant="ghost"
                size="icon"
                aria-label="Log out"
                title="Log out"
                disabled={leave.isPending}
                onClick={() => (isGuest ? setAsking(true) : leave.mutate(undefined, { onError: (error) => toast.error(describeError(error).message) }))}
            >
                {leave.isPending ? <Spinner /> : <LogOut />}
            </Button>
            {asking && (
                <ConfirmationDialog
                    title="Leave the guest account?"
                    message="You can't get back into it, so its quizzes and results will be gone."
                    confirmText="Leave"
                    destructive
                    mutation={leave}
                    variables={undefined}
                    onClose={() => setAsking(false)}
                />
            )}
        </>
    );
}
