import { useEffect, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface ScrollRevealProps {
  children: ReactNode;
  className?: string;
  delayMs?: number;
  distance?: 'sm' | 'md';
}

/**
 * Lightweight scroll-triggered entrance wrapper using IntersectionObserver.
 * Respects `prefers-reduced-motion` and reveals once cleanly without heavy dependencies.
 */
export function ScrollReveal({
  children,
  className,
  delayMs = 0,
  distance = 'md',
}: ScrollRevealProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(() => {
    if (typeof window === 'undefined') return true;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  });

  useEffect(() => {
    if (visible) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.05, rootMargin: '0px 0px 40px 0px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
      className={cn(
        'transition-[opacity,transform] duration-700 ease-out will-change-[opacity,transform]',
        visible
          ? 'opacity-100 translate-y-0'
          : distance === 'sm'
            ? 'opacity-0 translate-y-3'
            : 'opacity-0 translate-y-5',
        className,
      )}
    >
      {children}
    </div>
  );
}
