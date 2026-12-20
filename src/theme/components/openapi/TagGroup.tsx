import React, { useState, useEffect } from 'react';
import { OperationCard } from './OperationCard.js';
import { operationAnchorId, tagAnchorId } from '../../../core/openapi-anchors.js';
import { Description } from './Description.js';
import { Chevron } from './SchemaViewer.js';

interface TagGroupProps {
  tag: string;
  /** The spec's tag object, which carries the tag's description. */
  description?: Record<string, any>;
  operations: Array<{ method: string; path: string; operation: Record<string, any> }>;
  baseUrl: string;
}


export function TagGroup({ tag, description, operations, baseUrl }: TagGroupProps) {
  const [expanded, setExpanded] = useState(true);

  useEffect(() => {
    const onExpand = () => setExpanded(true);
    const onCollapse = () => setExpanded(false);
    window.addEventListener('clearify:expand-all', onExpand);
    window.addEventListener('clearify:collapse-all', onCollapse);
    return () => {
      window.removeEventListener('clearify:expand-all', onExpand);
      window.removeEventListener('clearify:collapse-all', onCollapse);
    };
  }, []);

  return (
    <div id={tagAnchorId(tag)} className="clearify-oa-tag">
      {/* Tag header */}
      <button type="button" onClick={() => setExpanded(!expanded)} className="clearify-oa-tag-toggle" aria-expanded={expanded}>
        <Chevron open={expanded} size={18} tag />
        <span className="clearify-oa-tag-name">{tag}</span>
        <span className="clearify-oa-tag-count">
          {operations.length} endpoint{operations.length !== 1 ? 's' : ''}
        </span>
      </button>

      <Description of={description} className="clearify-oa-tag-desc" />

      {/* Operations */}
      {expanded && (
        <div className="clearify-oa-tag-ops">
          {operations.map(({ method, path, operation }) => (
            <OperationCard
              key={`${method}-${path}`}
              method={method}
              path={path}
              operation={operation}
              baseUrl={baseUrl}
              anchorId={operationAnchorId(tag, method, path)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
