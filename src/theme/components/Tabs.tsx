import React, { Children, isValidElement } from 'react';
import { TabGroup } from './TabGroup.js';

interface TabProps {
  label: string;
  children: React.ReactNode;
}

export function Tab({ children }: TabProps) {
  return <>{children}</>;
}

interface TabsProps {
  children: React.ReactNode;
  /**
   * Follow the reader's choice: picking "pnpm" here shows "pnpm" in every
   * group of tabs that has it, on every page, and on the next visit. Set
   * `false` for tabs whose labels are not a choice to remember.
   */
  sync?: boolean;
}

export function Tabs({ children, sync = true }: TabsProps) {
  const tabs = Children.toArray(children).filter(isValidElement) as React.ReactElement<TabProps>[];
  return <TabGroup variant="tabs" sync={sync} labels={tabs.map((tab, i) => String(tab.props.label ?? `Tab ${i + 1}`))} panels={tabs} />;
}
