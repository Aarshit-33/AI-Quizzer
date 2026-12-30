import type { Difficulty, QuizCard } from '@/types';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = { EASY: 'Easy', MEDIUM: 'Medium', HARD: 'Hard' };
export const SOURCE_LABELS: Record<QuizCard['source'], string> = { LIBRARY: 'Ready-made', TOPIC: 'From a topic', NOTES: 'From your notes', PRACTICE: 'Progress test' };

const timeFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const formatTime = (date: string) => timeFormat.format(new Date(date));

export const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
export const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Like a stopwatch: 4:05. */
export const formatClock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** In words: 45 seconds, or 4:05 minutes. */
export const formatDuration = (seconds: number) => (seconds < 60 ? plural(seconds, 'second') : `${formatClock(seconds)} minutes`);

/** Guests have names like "guest-3fa2c1d0". Four letters are enough to tell them apart. */
export const displayName = (username: string) => (username.startsWith('guest-') ? `Guest ${username.slice(6, 10)}` : username);
