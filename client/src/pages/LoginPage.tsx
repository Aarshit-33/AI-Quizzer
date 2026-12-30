import { zodResolver } from '@hookform/resolvers/zod';
import { Clock } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { useLogin } from '@/api/account';
import { useAuth } from '@/auth-context';
import { PasswordField, TextField } from '@/components/form-fields';
import { FormError, SubmitButton } from '@/components/form-parts';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { FieldGroup } from '@/components/ui/field';
import { GuestButton } from './GuestButton';

const schema = z.object({ username: z.string().trim().min(1, 'Enter your username'), password: z.string().min(1, 'Enter your password') });

export default function LoginPage() {
    const { login, endedBy } = useAuth();
    const { state } = useLocation();
    const logIn = useLogin();
    const { control, handleSubmit } = useForm({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });

    return (
        <AuthLayout
            title="Log in"
            footer={<>New here? <Link to="/signup" state={state}>Create an account</Link></>}
        >
            <GuestButton />
            <form onSubmit={handleSubmit((values) => logIn.mutate(values, { onSuccess: login }))} noValidate>
                <FieldGroup>
                    {endedBy === 'expired' && !logIn.error && (
                        <Alert>
                            <Clock />
                            <AlertDescription>Your session has ended. Log in to continue where you were.</AlertDescription>
                        </Alert>
                    )}
                    <TextField control={control} name="username" label="Username" autoComplete="username" autoCapitalize="none" spellCheck={false} />
                    <PasswordField control={control} name="password" label="Password" autoComplete="current-password" />
                    <FormError error={logIn.error} />
                    <SubmitButton pending={logIn.isPending}>Log in</SubmitButton>
                </FieldGroup>
            </form>
        </AuthLayout>
    );
}
