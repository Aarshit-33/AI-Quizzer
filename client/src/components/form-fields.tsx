import { useId, useState } from 'react';
import type { ComponentProps, ReactNode } from 'react';
import { useController } from 'react-hook-form';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';
import { Eye, EyeOff } from 'lucide-react';
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group';
import { Textarea } from '@/components/ui/textarea';

interface BaseProps<T extends FieldValues> {
    control: Control<T>;
    name: FieldPath<T>;
    label: string;
    description?: ReactNode;
}

/** Joins a label, help text and error message to an input, for the eye and for screen readers. */
function useFormField<T extends FieldValues>({ control, name, label, description }: BaseProps<T>) {
    const id = useId();
    const { field, fieldState } = useController({ control, name });
    const error = fieldState.error?.message;
    const describedBy = [description && `${id}-help`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
    return {
        inputProps: { ...field, id, 'aria-invalid': fieldState.invalid, 'aria-describedby': describedBy },
        wrap: (input: ReactNode) => (
            <Field data-invalid={fieldState.invalid}>
                <FieldLabel htmlFor={id}>{label}</FieldLabel>
                {input}
                {description && <FieldDescription id={`${id}-help`}>{description}</FieldDescription>}
                {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
            </Field>
        ),
    };
}

/** The browser's own list. On phones it is easier to use than anything we could build. */
export function SelectField<T extends FieldValues>({ control, name, label, description, options, ...props }: BaseProps<T> & Omit<ComponentProps<'select'>, 'name' | 'defaultValue'> & { options: Record<string, string> }) {
    const { inputProps, wrap } = useFormField({ control, name, label, description });
    return wrap(
        <select {...props} {...inputProps} className="h-11 w-full rounded-md border border-input bg-background px-2.5 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:opacity-50 pointer-fine:h-10 pointer-fine:text-sm">
            {Object.entries(options).map(([value, text]) => <option key={value} value={value}>{text}</option>)}
        </select>,
    );
}

type InputProps = Omit<ComponentProps<'input'>, 'name' | 'defaultValue'>;

export function TextField<T extends FieldValues>({ control, name, label, description, ...props }: BaseProps<T> & InputProps) {
    const { inputProps, wrap } = useFormField({ control, name, label, description });
    return wrap(<Input {...props} {...inputProps} />);
}

export function TextareaField<T extends FieldValues>({ control, name, label, description, ...props }: BaseProps<T> & Omit<ComponentProps<'textarea'>, 'name' | 'defaultValue'>) {
    const { inputProps, wrap } = useFormField({ control, name, label, description });
    return wrap(<Textarea {...props} {...inputProps} />);
}

export function PasswordField<T extends FieldValues>({ control, name, label, description, ...props }: BaseProps<T> & InputProps) {
    const { inputProps, wrap } = useFormField({ control, name, label, description });
    const [visible, setVisible] = useState(false);
    return wrap(
        <InputGroup className="bg-card">
            <InputGroupInput {...props} {...inputProps} type={visible ? 'text' : 'password'} />
            <InputGroupAddon align="inline-end">
                <InputGroupButton
                    size="icon-sm"
                    className="size-9 pointer-fine:size-7"
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    onClick={() => setVisible(!visible)}
                >
                    {visible ? <EyeOff /> : <Eye />}
                </InputGroupButton>
            </InputGroupAddon>
        </InputGroup>,
    );
}
