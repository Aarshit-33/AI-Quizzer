import { useId, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import axios from 'axios';
import { FileUp, Info } from 'lucide-react';
import { useController, useForm } from 'react-hook-form';
import type { Control } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { useCreateQuiz, useQuizzes } from '@/api/quizzes';
import type { NewQuiz } from '@/api/quizzes';
import { useUser } from '@/auth-context';
import { SelectField, TextareaField, TextField } from '@/components/form-fields';
import { FormError } from '@/components/form-parts';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DIFFICULTY_LABELS, plural } from '@/lib/format';
import type { Difficulty } from '@/types';

const MAX_PDF = 3 * 1024 * 1024;
const COUNTS = { 3: '3 questions', 5: '5 questions', 7: '7 questions', 10: '10 questions' };
const MINUTES = { 0: 'No limit', 3: '3 minutes', 5: '5 minutes', 10: '10 minutes', 15: '15 minutes', 30: '30 minutes' };

// The same rules as on the server. Only the part that is open is checked.
const shared = { difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']), count: z.string(), minutes: z.string(), focus: z.string().trim().max(200, 'Use at most 200 characters') };
const anything = { topic: z.string(), text: z.string(), pdf: z.custom<File | null>() };
const schema = z.discriminatedUnion('source', [
    z.object({ ...shared, ...anything, source: z.literal('topic'), topic: z.string().trim().min(2, 'Enter a topic').max(200, 'Use at most 200 characters') }),
    z.object({
        ...shared, ...anything, source: z.literal('text'),
        text: z.string().trim().min(200, 'Add at least a few sentences, 200 characters or more').max(200_000, 'These notes are too long. The limit is 200,000 characters.'),
    }),
    z.object({
        ...shared, ...anything, source: z.literal('pdf'),
        pdf: z.custom<File>((file) => file instanceof File, { error: 'Choose a PDF', abort: true })
            .refine((file) => file.name.toLowerCase().endsWith('.pdf'), { error: 'This is not a PDF', abort: true })
            .refine((file) => file.size <= MAX_PDF, 'This PDF is too large. The limit is 3 MB.'),
    }),
]);
type Input = z.input<typeof schema>;
type Output = z.output<typeof schema>;
interface Values { source: Input['source']; topic: string; text: string; pdf: File | null; focus: string; difficulty: Difficulty; count: string; minutes: string }

function readAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string).split(',')[1] ?? '');
        reader.onerror = () => reject(reader.error ?? new Error('The file could not be read'));
        reader.readAsDataURL(file);
    });
}

async function toRequest({ source, topic, text, pdf, focus, difficulty, count, minutes }: Output): Promise<NewQuiz> {
    const base = { difficulty, count: Number(count), minutes: Number(minutes) || null };
    if (source === 'topic') return { ...base, topic };
    const notes = { ...base, focus: focus || undefined };
    return source === 'text' ? { ...notes, text } : { ...notes, pdf: await readAsBase64(pdf as File) };
}

function PdfField({ control }: { control: Control<Values, unknown, Output> }) {
    const id = useId();
    const { field: { value, onChange, onBlur, ref }, fieldState: { error } } = useController({ control, name: 'pdf' });
    return (
        <Field data-invalid={!!error}>
            <FieldLabel htmlFor={id}>Your PDF</FieldLabel>
            <label
                className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-input p-4 text-center text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring/50 hover:bg-muted"
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                    event.preventDefault();
                    onChange(event.dataTransfer.files[0] ?? null);
                }}
            >
                <FileUp className="size-6" aria-hidden />
                <span className="font-medium wrap-anywhere">{value ? value.name : 'Choose a PDF or drop it here'}</span>
                <input
                    id={id}
                    ref={ref}
                    type="file"
                    accept="application/pdf,.pdf"
                    className="sr-only"
                    aria-invalid={!!error}
                    aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
                    onBlur={onBlur}
                    onChange={(event) => onChange(event.target.files?.[0] ?? value)}
                />
            </label>
            <FieldDescription id={`${id}-help`}>Up to 3 MB. Scanned pages don't work, because they are pictures.</FieldDescription>
            {error && <FieldError id={`${id}-error`}>{error.message}</FieldError>}
        </Field>
    );
}

/** Topic, notes or PDF: everything needed to make a quiz. */
export function QuizMaker() {
    const { isGuest } = useUser();
    const usesLeft = useQuizzes().data?.aiUsesLeft;
    const navigate = useNavigate();
    const create = useCreateQuiz();
    const read = useMutation({ mutationFn: toRequest });
    const [source, setSource] = useState<Values['source']>('topic');
    const { control, handleSubmit, setValue, clearErrors } = useForm<Values, unknown, Output>({
        resolver: zodResolver(schema) as never,
        defaultValues: { source: 'topic', topic: '', text: '', pdf: null, focus: '', difficulty: 'MEDIUM', count: '5', minutes: '5' },
    });
    const pending = read.isPending || create.isPending;
    const error = read.error ?? create.error;
    // Without an answer it may have worked, and trying again would use up another quiz.
    const unsure = axios.isAxiosError(error) && !error.response && navigator.onLine;

    const onSubmit = handleSubmit((values) => read.mutate(values, {
        onSuccess: (request) => create.mutate(request, { onSuccess: (quiz) => navigate(`/quizzes/${quiz.id}`) }),
    }));

    const focusField = <TextField control={control} name="focus" label="What should it ask about? (optional)" placeholder="Such as the causes of inflation" description="For long notes, the AI looks for the parts that fit." />;

    return (
        <section>
            <h1 className="mb-5 text-4xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl">Turn your notes into a quiz</h1>
            <form onSubmit={onSubmit} noValidate className="rounded-lg border-2 border-foreground p-4 sm:p-5">
                {/* Nothing can be changed while the AI is writing. */}
                <fieldset disabled={pending}>
                    <FieldGroup className="gap-4">
                        <Tabs
                            value={source}
                            onValueChange={(value) => {
                                setSource(value as Values['source']);
                                setValue('source', value as Values['source']);
                                clearErrors();
                                create.reset();
                            }}
                        >
                            <TabsList className="mb-3 w-full max-w-xs">
                                <TabsTrigger value="topic">Topic</TabsTrigger>
                                <TabsTrigger value="text">Notes</TabsTrigger>
                                <TabsTrigger value="pdf">PDF</TabsTrigger>
                            </TabsList>
                            <TabsContent value="topic"><TextField control={control} name="topic" label="Topic" placeholder="Such as deadlocks in operating systems" autoComplete="off" className="pointer-fine:h-11 pointer-fine:text-base" /></TabsContent>
                            <TabsContent value="text">
                                <FieldGroup>
                                    <TextareaField control={control} name="text" label="Your notes" placeholder="Paste your notes here" className="max-h-80 min-h-40" />
                                    {focusField}
                                </FieldGroup>
                            </TabsContent>
                            <TabsContent value="pdf"><FieldGroup><PdfField control={control} />{focusField}</FieldGroup></TabsContent>
                        </Tabs>
                        <div className="grid grid-cols-2 items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                            <SelectField control={control} name="difficulty" label="Difficulty" options={DIFFICULTY_LABELS} />
                            <SelectField control={control} name="count" label="Length" options={COUNTS} />
                            <SelectField control={control} name="minutes" label="Time limit" options={MINUTES} />
                            <Button type="submit" size="lg" className="px-6 max-sm:px-3" disabled={pending || usesLeft === 0}>{pending && <Spinner />}{pending ? 'Writing…' : 'Make quiz'}</Button>
                        </div>
                        {unsure ? (
                            <Alert variant="destructive"><Info /><AlertDescription><p>We got no answer, but your quiz may be ready. Look for it in your quizzes before you try again.</p></AlertDescription></Alert>
                        ) : <FormError error={error} />}
                        {usesLeft === 0 && !error && (
                            <Alert>
                                <Info />
                                <AlertDescription>
                                    <p>There are no AI quizzes left for today. The ready-made ones still work{isGuest && <>, and <Link to="/signup" className="link">with an account</Link> you get more</>}.</p>
                                </AlertDescription>
                            </Alert>
                        )}
                    </FieldGroup>
                </fieldset>
            </form>
            <p role="status" className="mt-2 min-h-5 text-sm text-muted-foreground">
                {pending ? 'The AI is writing your quiz. This takes a few seconds, or up to a minute for long notes.' : usesLeft ? `You can make ${plural(usesLeft, 'more quiz', 'more quizzes')} today. The AI can be wrong, so check important facts.` : ''}
            </p>
        </section>
    );
}
