import React from 'react';
import { MethodBadge } from './MethodBadge.js';
import { ParameterTable } from './ParameterTable.js';
import { SchemaViewer } from './SchemaViewer.js';
import { ResponseList } from './ResponseList.js';
import { CodeExamples } from './CodeExamples.js';
import { Description } from './Description.js';

interface OperationCardProps {
  method: string;
  path: string;
  operation: Record<string, any>;
  baseUrl: string;
  anchorId: string;
}

export function OperationCard({ method, path, operation, baseUrl, anchorId }: OperationCardProps) {
  const summary = operation.summary ?? operation.description ?? `${method.toUpperCase()} ${path}`;
  const description = operation.description && operation.description !== summary ? operation.description : null;
  const parameters = operation.parameters ?? [];
  const requestBody = operation.requestBody;
  const responses = operation.responses ?? {};
  const security = operation.security;
  const deprecated = !!operation.deprecated;

  const bodySchema = requestBody?.content?.['application/json']?.schema;

  return (
    <div id={anchorId} className="clearify-operation-card">
      {/* Two columns: documentation, then code examples */}
      <div className="clearify-operation-layout">
        <div className="clearify-oa-doc-col">
          {/* Method + Path header */}
          <div className="clearify-oa-op-head">
            <MethodBadge method={method} />
            <span className={deprecated ? 'clearify-oa-path clearify-oa-deprecated-text' : 'clearify-oa-path'}>{path}</span>
            {deprecated && <span className="clearify-oa-deprecated">Deprecated</span>}
            {security && security.length > 0 && (
              <span className="clearify-oa-auth">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                Auth
              </span>
            )}
          </div>

          <div className="clearify-oa-summary">{summary}</div>

          {description && <Description of={operation} className="clearify-oa-op-desc" />}

          {parameters.length > 0 && <ParameterTable parameters={parameters} />}

          {bodySchema && (
            <div className="clearify-oa-block">
              <div className="clearify-oa-label">
                Request Body
                {requestBody?.required && <span className="clearify-required-badge clearify-required-badge--label">required</span>}
              </div>
              <div className="clearify-oa-body-box">
                <SchemaViewer schema={bodySchema} />
              </div>
            </div>
          )}

          <ResponseList responses={responses} />
        </div>

        <div className="clearify-oa-code-col">
          <div className="clearify-oa-label clearify-oa-label--examples">Examples</div>
          <CodeExamples
            method={method}
            path={path}
            baseUrl={baseUrl}
            parameters={parameters}
            requestBody={requestBody}
            security={security}
          />
        </div>
      </div>
    </div>
  );
}
