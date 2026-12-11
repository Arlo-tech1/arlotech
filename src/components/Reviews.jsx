import { useEffect, useState } from 'react';
import { Star } from 'lucide-react';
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
export function ApprovedReviews() {
  const [reviews, setReviews] = useState([]);
  const [showAll, setShowAll] = useState(false);
  useEffect(() => {
    let active = true;
    let currentController;
    const load = async () => {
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
        if (active && currentController === controller) setReviews([]);
      } finally {
        clearTimeout(timer);
      }
    };
    load();
    window.addEventListener('arlotech:reviews-updated', load);
    return () => {
      active = false;
      currentController?.abort();
      window.removeEventListener('arlotech:reviews-updated', load);
    };
  }, []);

  if (!reviews.length) return null;
  const visible = showAll ? reviews : reviews.slice(0, 3);
  return <section className="approved-reviews container" aria-labelledby="approved-reviews-title">
    <header><div><p className="section-kicker">From the people behind the projects</p><h2 id="approved-reviews-title">Good work.<br /><em>In their words.</em></h2></div><p>A few words from clients who have built with Arlotech.</p></header>
    <div className="approved-reviews-grid" id="approved-reviews-list">{visible.map((review, index) => <ReviewCard key={review.id || `${review.name}-${index}`} review={review} />)}</div>
    {reviews.length > 3 && <button className="approved-reviews-more" type="button" aria-expanded={showAll} aria-controls="approved-reviews-list" onClick={() => setShowAll(value => !value)}>{showAll ? 'Show fewer reviews' : `Read all ${reviews.length} reviews`}</button>}
  </section>;
}
