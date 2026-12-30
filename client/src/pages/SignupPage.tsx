import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link, useLocation } from 'react-router-dom';
import { z } from 'zod';
import { useSignup } from '@/api/account';
import { useAuth } from '@/auth-context';
import { PasswordField, TextField } from '@/components/form-fields';
import { FormError, SubmitButton } from '@/components/form-parts';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { FieldGroup } from '@/components/ui/field';
import { GuestButton } from './GuestButton';

// The same rules as on the server.
const schema = z.object({
    username: z.string().trim().min(1, 'Choose a username').regex(/^[A-Za-z0-9_]{3,20}$/, 'Use 3 to 20 letters, numbers or underscores'),
    password: z.string().min(8, 'Use at least 8 characters').max(200, 'Use at most 200 characters'),
});

export default function SignupPage() {
    const { login } = useAuth();
    const { state } = useLocation();
    const signUp = useSignup();
    const { control, handleSubmit } = useForm({ resolver: zodResolver(schema), defaultValues: { username: '', password: '' } });

    return (
        <AuthLayout
            title="Create an account"
            footer={<>Already have an account? <Link to="/login" state={state}>Log in</Link></>}
        >
            <GuestButton />
            <form onSubmit={handleSubmit((values) => signUp.mutate(values, { onSuccess: login }))} noValidate>
                <FieldGroup>
                    <TextField control={control} name="username" label="Username" autoComplete="username" autoCapitalize="none" spellCheck={false} />
                    <PasswordField control={control} name="password" label="Password" autoComplete="new-password" description="At least 8 characters." />
                    <FormError error={signUp.error} />
                    <SubmitButton pending={signUp.isPending}>Create account</SubmitButton>
                </FieldGroup>
            </form>
        </AuthLayout>
    );
}
