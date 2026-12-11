import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, Loader2, Star } from 'lucide-react';
import { submitClientReview, validateReviewInput } from '../services/reviewSubmission.js';
import './ReviewForm.css';

const initialReview = { name: '', business: '', rating: '', quote: '', website: '' };

export function ReviewPage() {
  const [review, setReview] = useState(initialReview);
  const [fields, setFields] = useState({});
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const formRef = useRef(null);
  const requestRef = useRef(null);
  const successRef = useRef(null);
  useEffect(() => () => requestRef.current?.abort(), []);
  useEffect(() => { if (sent) successRef.current?.focus(); }, [sent]);

  const update = event => {
    const { name, value } = event.target;
    setReview(current => ({ ...current, [name]: value }));
    setFields(current => ({ ...current, [name]: '' }));
    setError('');
  };
  const focusInvalidField = errors => {
    const name = Object.keys(errors)[0];
    formRef.current?.querySelector(`[name="${name}"]`)?.focus();
  };
  const submit = async event => {
    event.preventDefault();
    if (sending) return;
    const validation = validateReviewInput(review);
    setFields(validation.fields);
    setError('');
    if (Object.keys(validation.fields).length) {
      focusInvalidField(validation.fields);
      return;
    }
    const controller = new AbortController();
    requestRef.current = controller;
    setSending(true);
    try {
      await submitClientReview(review, { signal: controller.signal });
      if (!controller.signal.aborted) setSent(true);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(failure.message);
        if (Object.keys(failure.fields || {}).length) {
          setFields(failure.fields);
          focusInvalidField(failure.fields);
        }
      }
    } finally {
      if (!controller.signal.aborted) setSending(false);
    }
  };

  return <div className="review-page">
    <header className="review-page-heading container">
      <div><p className="section-kicker">Your experience matters</p><h1>Tell us how<br /><em>it went.</em></h1></div>
      <p>Worked with Arlotech? Share your experience, what you enjoyed, and where we can do better.</p>
    </header>
    <section className="review-page-content container" aria-label="Share a client review">
      <aside className="review-page-aside"><span className="review-page-mark" aria-hidden="true">A.</span><h2>A few honest words<br />go a long way.</h2><p>Your feedback helps us improve and gives future clients a clearer picture of working with Arlotech.</p><a href="/about">Get to know the studio <ArrowUpRight size={17} aria-hidden="true" /></a></aside>
      {sent ? <div className="review-success" ref={successRef} tabIndex={-1}>
        <span className="review-success-icon" aria-hidden="true"><Check size={28} /></span><p className="section-kicker">Review received</p><h2>Thank you<br />for sharing.</h2><p>Your review has been sent for approval. It will appear on the About page after Arlotech reviews and approves it.</p><a className="button" href="/about">Back to the studio <ArrowUpRight size={18} aria-hidden="true" /></a>
      </div> : <form className="review-form" ref={formRef} onSubmit={submit} aria-busy={sending}>
        <div className="review-form-row">
          <div className="review-field"><label htmlFor="review-name">Your name <span aria-hidden="true">*</span></label><input id="review-name" name="name" value={review.name} onChange={update} autoComplete="name" maxLength={100} required disabled={sending} aria-invalid={Boolean(fields.name)} aria-describedby={fields.name ? 'review-name-error' : undefined} placeholder="How should we credit you?" />{fields.name && <p className="review-field-error" id="review-name-error">{fields.name}</p>}</div>
          <div className="review-field"><label htmlFor="review-business">Business <span className="review-optional">optional</span></label><input id="review-business" name="business" value={review.business} onChange={update} autoComplete="organization" maxLength={120} disabled={sending} aria-invalid={Boolean(fields.business)} aria-describedby={fields.business ? 'review-business-error' : undefined} placeholder="Your business or project" />{fields.business && <p className="review-field-error" id="review-business-error">{fields.business}</p>}</div>
        </div>
        <fieldset className="review-rating-field" disabled={sending} aria-describedby={`review-rating-hint${fields.rating ? ' review-rating-error' : ''}`}>
          <legend>Your rating <span aria-hidden="true">*</span></legend><p id="review-rating-hint">Choose from 1 to 5 stars.</p>
          <div className="review-rating-options" onMouseLeave={() => setHoverRating(0)}>{[1, 2, 3, 4, 5].map(rating => <label key={rating} className={`review-rating-option${(hoverRating || Number(review.rating)) >= rating ? ' is-filled' : ''}`} onMouseEnter={() => setHoverRating(rating)}>
            <input type="radio" name="rating" value={rating} checked={review.rating === String(rating)} onChange={update} required aria-invalid={Boolean(fields.rating)} aria-label={`${rating} out of 5 stars`} /><Star size={29} strokeWidth={1.5} aria-hidden="true" /><span aria-hidden="true">{rating}</span>
          </label>)}</div>
          {fields.rating && <p className="review-field-error" id="review-rating-error">{fields.rating}</p>}
        </fieldset>
        <div className="review-field"><label htmlFor="review-quote">Your experience <span aria-hidden="true">*</span></label><textarea id="review-quote" name="quote" value={review.quote} onChange={update} minLength={10} maxLength={1200} rows={6} required disabled={sending} aria-invalid={Boolean(fields.quote)} aria-describedby={`review-quote-hint${fields.quote ? ' review-quote-error' : ''}`} placeholder="Tell us about the project and what it was like working together." /><div className="review-quote-helper" id="review-quote-hint"><span>10–1,200 characters</span><span>{Array.from(review.quote).length} / 1,200</span></div>{fields.quote && <p className="review-field-error" id="review-quote-error">{fields.quote}</p>}</div>
        <div className="review-honeypot" aria-hidden="true"><label htmlFor="review-website">Leave this field empty</label><input id="review-website" name="website" type="text" value={review.website} onChange={update} autoComplete="off" tabIndex={-1} /></div>
        {error && <p className="review-form-error" role="alert">{error}</p>}
        <div className="review-submit"><button className="button" type="submit" disabled={sending}>{sending ? <><Loader2 className="review-sending-icon" size={18} aria-hidden="true" />Sending your review…</> : <>Send your review <ArrowUpRight size={18} aria-hidden="true" /></>}</button><p>Reviews are checked before they appear on the website. Your name, business, rating and review will be public once approved.</p></div>
      </form>}
    </section>
  </div>;
}
