import { ArrowUpRight } from 'lucide-react';
import './InformationPages.css';

// Existing published policies, preserved during the visual refresh.
const policies = {
  privacy: {
    title: 'Privacy policy',
    intro: 'We collect only what we need to respond to inquiries, and we process information securely as part of our project services.',
    blocks: [
      { title: 'Website scope', body: 'This policy applies to personal information collected through the Arlotech website, including contact forms, briefing submissions, and inquiry messages submitted via the site.' },
      { title: 'Information we collect', body: 'We may collect contact details, project briefing information, and optional business metrics to scope proposals and deliver premium solutions.' },
      { title: 'How we use data', list: ['To respond to briefs and schedule discovery sessions.', 'To evaluate technical requirements and recommend solutions.', 'To manage communication and improve our service delivery.'] },
      { title: 'Security and retention', body: 'We protect data with industry-standard controls, encrypt communication, and retain information only for as long as necessary to support project work and client relationships.' },
    ],
  },
  terms: {
    title: 'Terms of service',
    intro: 'These terms apply to our planning, proposal, and delivery of product engineering and design services.',
    blocks: [
      { title: 'Website terms', body: 'These terms apply to use of the Arlotech website, including contact forms, request submissions, and the information shared through our online inquiry process.' },
      { title: 'Project engagements', body: 'Engagements are scoped based on the information provided during the intake process and confirmed through our proposed delivery plan.' },
      { title: 'Deliverables and ownership', body: 'Deliverables are clearly defined in every proposal. Intellectual property and code ownership are transferred according to the project agreement. We retain the right to showcase non-confidential work in our portfolio.' },
      { title: 'Payment and timelines', body: 'Payment terms are agreed at engagement start. Timelines are based on the approved scope and may change if scope evolves beyond the original delivery plan.' },
    ],
  },
};

export function LegalPage({ type }) {
  const policy = policies[type];
  return <>
    <header className="page-intro container information-intro">
      <p className="section-kicker">The details</p>
      <h1>{policy.title}<span>.</span></h1>
      <p>{policy.intro}</p>
    </header>
    <article className="container information-body" aria-label={policy.title}>
      {policy.blocks.map(block => <section key={block.title}>
        <h2>{block.title}</h2>
        {block.body && <p>{block.body}</p>}
        {block.list && <ul>{block.list.map(item => <li key={item}>{item}</li>)}</ul>}
      </section>)}
      <a href="/contact" className="text-link">Questions? Get in touch <ArrowUpRight size={18} aria-hidden="true" /></a>
    </article>
  </>;
}

const infrastructure = [
  ['Performance', 'Lean pages, well-sized imagery, and careful loading help the important content show up quickly.'],
  ['Security', 'HTTPS, sensible access controls, and regular updates are part of a responsible launch and maintenance plan.'],
  ['Maintainability', 'Clear structure and documented handover make it easier to update your content and grow the site over time.'],
  ['Measurement', 'We can connect analytics and search tools so you can understand what people use and where to improve.'],
];

export function InfrastructurePage() {
  return <>
    <header className="page-intro container information-intro">
      <p className="section-kicker">The foundations</p>
      <h1>A good site should<br /><em>work quietly.</em></h1>
      <p>The visible design is only part of the experience. We pay attention to the foundations that keep a website fast, safe, and useful after launch.</p>
    </header>
    <div className="container infrastructure-cards">
      {infrastructure.map(([title, body], index) => <section key={title} data-reveal>
        <span className="infrastructure-number">0{index + 1}</span>
        <h2>{title}</h2><p>{body}</p>
      </section>)}
    </div>
    <section className="page-next container"><div><h2>Need a fresh start?</h2><p>Tell us what is happening with your website.</p></div><a className="button" href="/contact">Talk through your project <ArrowUpRight size={18} aria-hidden="true" /></a></section>
  </>;
}
