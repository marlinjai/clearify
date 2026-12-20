import React, { Children, isValidElement } from 'react';
import { TabGroup } from './TabGroup.js';

interface CodeGroupProps {
  children: React.ReactNode;
  /** Follow the reader's choice across groups, as `Tabs` does. Default true. */
  sync?: boolean;
}

/** The label of a code block: its language, as the highlighter marks it. */
function codeLabel(block: React.ReactElement<any>, i: number): string {
  return block.props?.['data-language'] ?? block.props?.className?.match(/language-(\w+)/)?.[1] ?? `Tab ${i + 1}`;
}

export function CodeGroup({ children, sync = true }: CodeGroupProps) {
  const blocks = Children.toArray(children).filter(isValidElement) as React.ReactElement<any>[];
  return <TabGroup variant="code" sync={sync} labels={blocks.map(codeLabel)} panels={blocks} />;
}
