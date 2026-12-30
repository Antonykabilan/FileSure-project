import { useEffect, useRef, useState, type RefObject } from 'react';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function supportsObserver(): boolean {
  return typeof IntersectionObserver !== 'undefined';
}

/**
 * Becomes true the first time the element is seen, and immediately when
 * IntersectionObserver is unavailable or reduced motion is requested.
 */
export function useInView<T extends Element>(
  rootMargin = '0px 0px -8% 0px',
  threshold = 0.05,
): { ref: RefObject<T | null>; inView: boolean; reducedMotion: boolean } {
  const ref = useRef<T | null>(null);
  const [reducedMotion] = useState(prefersReducedMotion);
  const [inView, setInView] = useState(
    () => prefersReducedMotion() || !supportsObserver(),
  );

  useEffect(() => {
    if (reducedMotion || !supportsObserver()) return;
    const node = ref.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin, threshold },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [rootMargin, threshold, reducedMotion]);

  return { ref, inView, reducedMotion };
}
