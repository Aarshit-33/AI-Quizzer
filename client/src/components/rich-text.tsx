/** Shows `code` in a code font. Everything else is plain text, so nothing from the AI can become part of the page. */
export function RichText({ text }: { text: string }) {
    return text.split(/(`[^`]+`)/).map((part, i) => (
        /^`[^`]+`$/.test(part) ? <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.9em]">{part.slice(1, -1)}</code> : part
    ));
}
