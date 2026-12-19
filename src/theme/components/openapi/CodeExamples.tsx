import React, { useState, useMemo, useRef } from 'react';
import { generateSnippets } from './generate-snippets.js';

interface CodeExamplesProps {
  method: string;
  path: string;
  baseUrl: string;
  parameters?: any[];
  requestBody?: Record<string, any>;
  security?: Array<Record<string, string[]>>;
}

export function CodeExamples({ method, path, baseUrl, parameters, requestBody, security }: CodeExamplesProps) {
  const [activeTab, setActiveTab] = useState(0);
  const [copied, setCopied] = useState(false);
  const codeRef = useRef<HTMLPreElement>(null);

  const snippets = useMemo(
    () => generateSnippets({ method, path, baseUrl, parameters, requestBody, security }),
    [method, path, baseUrl, parameters, requestBody, security]
  );

  const handleCopy = async () => {
    const text = codeRef.current?.textContent ?? snippets[activeTab]?.code ?? '';
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="clearify-oa-examples">
      <div className="clearify-oa-examples-bar">
        <div className="clearify-oa-examples-tabs">
          {snippets.map((tab, i) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => setActiveTab(i)}
              className="clearify-oa-examples-tab"
              aria-pressed={i === activeTab}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button type="button" onClick={handleCopy} className="clearify-oa-copy" data-copied={copied}>
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <pre ref={codeRef} className="clearify-oa-code">
        <code>{snippets[activeTab]?.code ?? ''}</code>
      </pre>
    </div>
  );
}
