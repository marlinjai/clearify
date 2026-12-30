import React from 'react';
import { ChevronRight } from 'lucide-react';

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
        <ChevronRight size={16} strokeWidth={2} aria-hidden="true" className="clearify-accordion-chevron" />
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
