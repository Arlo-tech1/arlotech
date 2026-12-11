import { useEffect, useState } from 'react';
import { ArrowUpRight, Star } from 'lucide-react';
import { safeImageUrl } from '../services/posts.js';
import './Reviews.css';

function ReviewAvatar({ review }) {
  const [failed, setFailed] = useState(false);
  const image = safeImageUrl(review.image);
  useEffect(() => { setFailed(false); }, [image]);
  return <span className="approved-review-avatar" aria-hidden="true">
    {image && !failed ? <img src={image} alt="" loading="lazy" width="44" height="44" onError={() => setFailed(true)} /> : review.name.slice(0, 1).toUpperCase()}
  </span>;
}

function ReviewCard({ review }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = review.quote.length > 280;
  const rating = new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(Number(review.rating));
  return <figure className="approved-review">
    <div className="approved-review-rating" role="img" aria-label={`${rating} out of 5 stars`}><Star size={15} fill="currentColor" aria-hidden="true" /><span aria-hidden="true">{rating} / 5</span></div>
    <blockquote className={isLong && !expanded ? 'is-collapsed' : undefined}><p>{review.quote}</p></blockquote>
    {isLong && <button className="approved-review-expand" type="button" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? 'Read less' : 'Read full review'}</button>}
    <figcaption><ReviewAvatar review={review} /><span><strong>{review.name}</strong>{review.business && <span>{review.business}</span>}</span></figcaption>
  </figure>;
}

/** Only actual, approved CMS reviews are displayed; no sample content is used. */
export function ApprovedReviews({ asPage = false } = {}) {
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    let currentController;
    const load = async () => {
      setLoading(true);
      setError(false);
      currentController?.abort();
      const controller = new AbortController();
      currentController = controller;
      const timer = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await fetch('/api/reviews.php', {
          headers: { Accept: 'application/json' }, credentials: 'omit', cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw new Error('Reviews unavailable');
        const data = await response.json();
        if (!Array.isArray(data)) throw new Error('Invalid reviews');
        const approved = data.filter(review => review && review.status === 'approved'
          && typeof review.name === 'string' && review.name.trim()
          && typeof review.quote === 'string' && review.quote.trim()
          && Number.isFinite(Number(review.rating)) && Number(review.rating) >= 1 && Number(review.rating) <= 5)
          .map(review => ({ ...review, name: review.name.trim(), quote: review.quote.trim(), business: typeof review.business === 'string' ? review.business.trim() : '' }))
          .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
        if (active && currentController === controller) setReviews(approved);
      } catch {
        if (active && currentController === controller) { setReviews([]); setError(true); }
      } finally {
        clearTimeout(timer);
        if (active && currentController === controller) setLoading(false);
      }
    };
    load();
    window.addEventListener('arlotech:reviews-updated', load);
    return () => {
      active = false;
      currentController?.abort();
      window.removeEventListener('arlotech:reviews-updated', load);
    };
  }, [revision]);

  if (!asPage && !reviews.length) return null;
  const visible = asPage ? reviews : reviews.slice(0, 3);
  const Heading = asPage ? 'h1' : 'h2';
  return <section className={`approved-reviews container${asPage ? ' approved-reviews-page' : ''}`} aria-labelledby="approved-reviews-title">
    <header><div><p className="section-kicker">From the people behind the projects</p><Heading id="approved-reviews-title">Good work.<br /><em>In their words.</em></Heading></div><p>{asPage ? 'Read the approved reviews shared by clients who have built with Arlotech.' : 'A few words from clients who have built with Arlotech.'}</p></header>
    {asPage && loading && <p role="status">Loading client reviews…</p>}
    {asPage && !loading && error && <div className="approved-reviews-notice" role="status"><p>Reviews are temporarily unavailable. Please try again.</p><button className="button" type="button" onClick={() => setRevision(value => value + 1)}>Try again</button></div>}
    {asPage && !loading && !error && !reviews.length && <p>Client reviews will appear here after they have been approved.</p>}
    <div className="approved-reviews-grid" id="approved-reviews-list">{visible.map((review, index) => <ReviewCard key={review.id || `${review.name}-${index}`} review={review} />)}</div>
    {!asPage && <a className="approved-reviews-more" href="/client-reviews">View more reviews <ArrowUpRight size={18} aria-hidden="true" /></a>}
    {asPage && <a className="approved-reviews-more" href="/reviews">Leave a review <ArrowUpRight size={18} aria-hidden="true" /></a>}
  </section>;
}
