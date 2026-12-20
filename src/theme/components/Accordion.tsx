import React from 'react';

interface AccordionProps {
  title: string;
  defaultOpen?: boolean;
  icon?: string;
  children: React.ReactNode;
}

/**
 * A disclosure built on the browser's own `<details>`: keyboard and screen
 * readers get its open state, a closed panel's links are out of the tab
 * order, it works before the script loads, and find-in-page opens it.
 */
export function Accordion({ title, defaultOpen = false, icon, children }: AccordionProps) {
  return (
    <details className="clearify-accordion" open={defaultOpen || undefined}>
      <summary className="clearify-accordion-trigger">
        <svg
          className="clearify-accordion-chevron"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
        {icon && (
          <span className="clearify-accordion-icon" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className="clearify-accordion-title">{title}</span>
      </summary>
      <div className="clearify-accordion-body">{children}</div>
    </details>
  );
}

interface AccordionGroupProps {
  children: React.ReactNode;
}

export function AccordionGroup({ children }: AccordionGroupProps) {
  return <div className="clearify-accordion-group">{children}</div>;
}
