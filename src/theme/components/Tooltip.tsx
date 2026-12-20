import React, { useEffect, useId, useRef, useState } from 'react';

interface TooltipProps {
  children: React.ReactNode;
  content: string;
  position?: 'top' | 'bottom' | 'left' | 'right';
}

/** The gap kept between a tooltip and the edge of the window. */
const EDGE = 8;

/**
 * How far to move a tooltip sideways so it stays inside the window, given
 * where it would sit without moving and the window's width.
 */
export function tooltipShift(left: number, right: number, viewportWidth: number): number {
  if (right - left > viewportWidth - 2 * EDGE) return EDGE - left;
  if (left < EDGE) return EDGE - left;
  if (right > viewportWidth - EDGE) return viewportWidth - EDGE - right;
  return 0;
}

/**
 * A short hint shown while the pointer is over the text or it has keyboard
 * focus; Escape hides it. Screen readers read it as the text's description.
 */
export function Tooltip({ children, content, position = 'top' }: TooltipProps) {
  const id = useId();
  const tip = useRef<HTMLSpanElement>(null);
  const wrapper = useRef<HTMLSpanElement>(null);
  const [dismissed, setDismissed] = useState(false);
  const [shift, setShift] = useState(0);
  // Shown because of the pointer or focus: Escape must hide it either way
  // (WCAG 1.4.13), not only while the wrapper itself has focus.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const active = hovered || focused;

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDismissed(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active]);

  // Above or below the text, a hint near the window's edge would be cut off:
  // measure where it sits unshifted and move it back inside.
  const place = () => {
    const el = tip.current;
    if (!el || (position !== 'top' && position !== 'bottom')) return;
    const box = el.getBoundingClientRect();
    const unshifted = { left: box.left - shift, right: box.right - shift };
    setShift(tooltipShift(unshifted.left, unshifted.right, document.documentElement.clientWidth));
  };

  return (
    <span
      ref={wrapper}
      className={`clearify-tooltip-wrapper${dismissed ? ' clearify-tooltip-wrapper--dismissed' : ''}`}
      // Focusable, so a keyboard reaches the hint too.
      tabIndex={0}
      aria-describedby={id}
      onFocus={() => {
        setFocused(true);
        place();
      }}
      onMouseEnter={() => {
        setHovered(true);
        place();
      }}
      onBlur={() => {
        setFocused(false);
        // The pointer is still over the word: the hover keeps the hint, and Escape.
        if (!hovered) setDismissed(false);
      }}
      onMouseLeave={() => {
        setHovered(false);
        // Still focused: stay dismissed until focus leaves too.
        if (!focused) setDismissed(false);
      }}
    >
      {children}
      <span
        ref={tip}
        id={id}
        role="tooltip"
        className={`clearify-tooltip clearify-tooltip--${position}`}
        style={shift ? ({ '--clearify-tooltip-shift': `${shift}px` } as React.CSSProperties) : undefined}
      >
        {content}
      </span>
    </span>
  );
}
