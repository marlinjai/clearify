import React, { useId, useRef, useState } from 'react';

/** What the endpoint receives, as JSON. */
export interface FeedbackPayload {
  /** The page's address on the site, e.g. `/shop/quickstart`. */
  page: string;
  title: string;
  helpful: boolean;
  /** Only when the reader wrote one. */
  comment?: string;
}

type Status = 'idle' | 'sending' | 'sent' | 'error';

const MAX_COMMENT = 2000;

/** Sends one answer; resolves true when the endpoint took it (2xx). */
export async function sendFeedback(endpoint: string, payload: FeedbackPayload, post: typeof fetch = fetch): Promise<boolean> {
  try {
    const response = await post(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      // The reader may leave the page right after answering.
      keepalive: true,
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * "Was this page helpful?" with Yes and No, then an optional comment. Each
 * answer is sent at once; choosing the other answer sends it again, and a
 * failed send can be retried. It starts over on every page.
 */
export function PageFeedback({ endpoint, page: address, title }: { endpoint: string; page: string; title: string }) {
  const id = useId();
  // `/install/` and `/install` are one page: answers group by its route.
  const page = address.replace(/\/+$/, '') || '/';
  const [helpful, setHelpful] = useState<boolean | null>(null);
  const [answer, setAnswer] = useState<Status>('idle');
  const [comment, setComment] = useState('');
  const [commentStatus, setCommentStatus] = useState<Status>('idle');
  // Each answer starts a new round: a reply from an earlier round (a comment
  // still on its way when the reader changed the answer) is ignored.
  const round = useRef(0);

  const answerWith = async (value: boolean) => {
    const mine = ++round.current;
    setHelpful(value);
    setAnswer('sending');
    // A changed answer asks for its own comment.
    setComment('');
    setCommentStatus('idle');
    const ok = await sendFeedback(endpoint, { page, title, helpful: value });
    if (round.current === mine) setAnswer(ok ? 'sent' : 'error');
  };

  const sendComment = async (event: React.FormEvent) => {
    event.preventDefault();
    const text = comment.trim();
    if (!text || helpful === null) return;
    const mine = round.current;
    setCommentStatus('sending');
    const ok = await sendFeedback(endpoint, { page, title, helpful, comment: text });
    if (round.current === mine) setCommentStatus(ok ? 'sent' : 'error');
  };

  return (
    <section className="clearify-feedback" aria-labelledby={`${id}-q`}>
      <div className="clearify-feedback-row">
        {/* Not a heading: it would join the page's "On this page" list. */}
        <p className="clearify-feedback-question" id={`${id}-q`}>
          Was this page helpful?
        </p>
        <div className="clearify-feedback-answers">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              className="clearify-feedback-answer"
              aria-pressed={helpful === value}
              disabled={answer === 'sending'}
              onClick={() => answerWith(value)}
            >
              {value ? 'Yes' : 'No'}
            </button>
          ))}
        </div>
      </div>

      <p className="clearify-feedback-status" role="status">
        {answer === 'sent' && commentStatus !== 'sent' && 'Thanks for telling us.'}
        {commentStatus === 'sent' && 'Thanks, your comment was sent.'}
      </p>
      {(answer === 'error' || commentStatus === 'error') && (
        <p className="clearify-feedback-error" role="alert">
          Could not send your {commentStatus === 'error' ? 'comment' : 'answer'}. Check your connection and try again.
          {answer === 'error' && helpful !== null && (
            <>
              {' '}
              <button type="button" className="clearify-feedback-retry" onClick={() => answerWith(helpful)}>
                Try again
              </button>
            </>
          )}
        </p>
      )}

      {answer === 'sent' && commentStatus !== 'sent' && (
        <form className="clearify-feedback-form" onSubmit={sendComment}>
          <label htmlFor={`${id}-comment`} className="clearify-feedback-label">
            {helpful ? 'What helped? (optional)' : 'What was missing or wrong? (optional)'}
          </label>
          <textarea
            id={`${id}-comment`}
            className="clearify-feedback-comment"
            rows={3}
            maxLength={MAX_COMMENT}
            value={comment}
            onChange={(event) => {
              setComment(event.target.value);
              if (commentStatus === 'error') setCommentStatus('idle');
            }}
          />
          <button type="submit" className="clearify-feedback-send" disabled={!comment.trim() || commentStatus === 'sending'}>
            {commentStatus === 'sending' ? 'Sending' : 'Send comment'}
          </button>
        </form>
      )}
    </section>
  );
}
