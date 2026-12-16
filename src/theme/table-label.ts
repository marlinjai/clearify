import React from 'react';

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

type WithChildren = React.ReactElement<{ children?: React.ReactNode }>;

/** The first table row, searched depth first (thead before tbody). */
function firstRow(node: React.ReactNode): WithChildren | undefined {
  for (const child of React.Children.toArray(node)) {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child)) continue;
    if (child.type === 'tr') return child;
    const row = firstRow(child.props.children);
    if (row) return row;
  }
  return undefined;
}

/** "Table: Option, Meaning" from the first row's header cells, else "Table". */
export function tableLabel(children: React.ReactNode): string {
  const row = firstRow(children);
  const headers = row
    ? React.Children.toArray(row.props.children)
        .filter((c): c is WithChildren => React.isValidElement(c) && c.type === 'th')
        .map((c) => textOf(c.props.children).trim())
        .filter(Boolean)
    : [];
  if (headers.length === 0) return 'Table';
  const label = `Table: ${headers.join(', ')}`;
  return label.length > 120 ? `${label.slice(0, 117)}...` : label;
}
