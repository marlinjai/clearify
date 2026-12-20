import React from 'react';

interface MethodBadgeProps {
  method: string;
}

/** An HTTP method, coloured by method (styles: `.clearify-method-*` in globals.css). */
export function MethodBadge({ method }: MethodBadgeProps) {
  const upper = method.toUpperCase();
  return <span className={`clearify-method-badge clearify-method-${upper.toLowerCase()}`}>{upper}</span>;
}
