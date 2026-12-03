// Calls `onVisible` when the observed element is in the visible area: that is how the bottom of the conversations
// table asks for the next batch. Observing starts again at each change of `key` (a batch added): a new observer
// signals at once an element that stayed visible, when the batch was not enough to fill the screen.
import { useEffect, useRef } from 'react';

export function useWhenVisible<E extends Element>(onVisible: () => void, key: unknown) {
    const ref = useRef<E>(null);
    const callback = useRef(onVisible);
    callback.current = onVisible;
    useEffect(() => {
        const element = ref.current;
        if (!element) return;
        void key;
        const observer = new IntersectionObserver(entries => {
            if (entries.some(e => e.isIntersecting)) callback.current();
        });
        observer.observe(element);
        return () => observer.disconnect();
    }, [key]);
    return ref;
}
