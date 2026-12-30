import { useEffect, useState } from 'react';

const secondsUntil = (time: number | null) => (time === null ? null : Math.max(0, Math.ceil((time - Date.now()) / 1000)));

/** Counts down to a moment. It reads the clock each time, so it is still right after the laptop was closed. */
export function useSecondsLeft(endsAt: number | null): number | null {
    const [left, setLeft] = useState(() => secondsUntil(endsAt));
    useEffect(() => {
        const update = () => setLeft(secondsUntil(endsAt));
        update();
        if (endsAt === null) return;
        const timer = setInterval(update, 250);
        return () => clearInterval(timer);
    }, [endsAt]);
    return left;
}
