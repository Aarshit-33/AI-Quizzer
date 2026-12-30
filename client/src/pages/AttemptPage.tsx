import { useParams } from 'react-router-dom';
import { useAttempt } from '@/api/quizzes';
import { QueryView } from '@/components/states';
import { ResultView } from './ResultView';
import { TakeQuiz } from './TakeQuiz';

/** One try at a quiz: the questions while it runs, and the result afterwards. */
export default function AttemptPage() {
    const { id = '' } = useParams();
    const query = useAttempt(id);
    return (
        <QueryView query={query} data={query.data}>
            {(attempt) => (attempt.status === 'OPEN' ? <TakeQuiz key={attempt.id} attempt={attempt} /> : <ResultView attempt={attempt} />)}
        </QueryView>
    );
}
