import { posts } from '../content.js';

// Offline/static-preview articles only. A successful CMS response, including an
// empty list, always takes precedence over this collection on the public blog.
// Original editorial expansions of the existing Arlotech post summaries.
// The article interface follows the public blog-13 description (sticky contents
// and section progress). Licensed React Bits Pro source was not installed.
const articles = {
  'professional-website-doubles-credibility': {
    title: 'Build a website people can trust.', category: 'Design', cover: '/previews/hof.webp', coverAlt: 'H.O.F Studio website from the Arlotech portfolio',
    introduction: 'A first impression starts a conversation. A useful website gives that conversation somewhere to go. Clear information, relevant work and an obvious next step help visitors decide whether your business is right for them.',
    takeaway: 'Make your offer understandable, show the work behind it, and make the next step easy to find.',
    sections: [
      { id: 'clear-offer', title: 'Start with a clear offer', paragraphs: ['Write down what you do, who you help and what someone can ask you to deliver. Put that idea near the top of the page in language your customers use.', 'A short headline can carry personality. The sentence beneath it should carry the explanation. Read both together and ask whether someone new to the business would understand the offer without a phone call.'] },
      { id: 'relevant-work', title: 'Show work with context', paragraphs: ['Choose examples that connect to the kind of enquiry you want. A photograph, website preview or product screen becomes more useful when you explain what the project involved.', 'Keep each description concrete. Name the type of work and the brief. Add outcomes only when you can support them; an honest explanation is enough to start a good conversation.'], list: ['Show a small selection on the homepage.', 'Give the complete portfolio its own page.', 'Keep project links and screenshots current.'] },
      { id: 'next-step', title: 'Make the next step obvious', paragraphs: ['Decide what a visitor should be able to do after reviewing the work: enquire, book a conversation or request a quote. Give that action a clear label and a consistent place.', 'Ask only for the information needed to begin. A name, a contact address and a short description of the project can be a practical starting point. Explain what happens after someone gets in touch.'] },
      { id: 'consistency', title: 'Let the details agree', paragraphs: ['Review the business name, services, contact details and tone across every page. A beautiful homepage cannot explain an outdated service page or a broken project link.', 'Before launch, follow the same path a customer would take. Read the offer, explore a project, open the contact page and complete the form. Treat the entire journey as part of the design.'] },
    ],
  },
  'why-small-business-needs-website-2026': {
    title: 'Give your business a home online.', category: 'Strategy', cover: '/previews/itan-clothing.webp', coverAlt: 'Itan Clothing website from the Arlotech portfolio',
    introduction: 'Your website can bring the important parts of your business together: what you offer, the work you have done, answers to common questions and a way to get in touch. Start with the job it needs to do.',
    takeaway: 'Choose a useful first version that you can keep accurate and improve over time.',
    sections: [
      { id: 'purpose', title: 'Choose a primary purpose', paragraphs: ['An appointment-led service, a clothing store and a software product need different journeys. Begin with the action that matters to your business and work backwards.', 'For a service business, the first version might explain the offer, demonstrate relevant work and collect enquiries. For a store, product information, delivery details and checkout deserve the most attention.'] },
      { id: 'content', title: 'Gather the essentials', paragraphs: ['A useful brief begins with content. Collect the business description, service details, photographs, contact information and questions people already ask you.', 'Mark any information that still needs a decision. It is easier to plan around a missing price or photograph when it is visible at the start.'], list: ['A plain-language description of your offer.', 'Current photographs or examples of work.', 'The best way for customers to contact you.', 'The questions that usually come before an enquiry.'] },
      { id: 'structure', title: 'Give each page a job', paragraphs: ['Keep the homepage focused on the overall story. Use separate pages when a service, project or topic needs more explanation.', 'Map a simple path through the site. Someone who arrives on a service page should still be able to find relevant work and take the next step without returning to the homepage.'] },
      { id: 'after-launch', title: 'Plan for after launch', paragraphs: ['Decide who will update the content, where project assets will live and how enquiries will be handled. A website needs an owner for these everyday decisions.', 'Keep a short improvement list. Let real questions from customers help you decide what to clarify or add next, instead of expanding the site simply because another feature is available.'] },
    ],
  },
  '10-seo-tips-that-work': {
    title: 'Ten foundations for a useful, findable website.', category: 'Development', cover: '/previews/lfciworoko.webp', coverAlt: 'LFC Iworoko website from the Arlotech portfolio',
    introduction: 'A sensible SEO starting point is a website that people can understand and search engines can explore. These ten checks turn that broad aim into a practical review.',
    takeaway: 'Build clear pages around real questions, then maintain the details that help people find and use them.',
    sections: [
      { id: 'page-purpose', title: 'Give each page a purpose', paragraphs: ['Start the review with the information itself. A page should explain a recognisable topic and earn its place in the navigation.'], list: ['1. Choose one useful topic for each main page.', '2. Answer the questions a customer would ask about it.'] },
      { id: 'titles', title: 'Write useful titles and summaries', paragraphs: ['Give pages descriptive, distinct titles. Write a short description that accurately summarises the page. Google may use different page content when it creates a search snippet.'], list: ['3. Give every page a clear and relevant title.', '4. Write a specific description for that page.'], source: { label: 'Google Search Central: SEO Starter Guide', href: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide' } },
      { id: 'connections', title: 'Connect the content', paragraphs: ['Use links that explain their destination. Where an image conveys useful information, give it an appropriate text alternative.'], list: ['5. Link related services, projects and articles together.', '6. Describe meaningful images with suitable alternative text.'], source: { label: 'Google Search Central: SEO Starter Guide', href: 'https://developers.google.com/search/docs/fundamentals/seo-starter-guide' } },
      { id: 'experience', title: 'Review the experience', paragraphs: ['Open important pages on a phone and try the tasks they support. Use performance measurements to identify concrete problems rather than guessing from how the site feels on one device.'], list: ['7. Check navigation, text and forms on small screens.', '8. Review loading, responsiveness and layout stability.'], source: { label: 'web.dev: Web Vitals', href: 'https://web.dev/articles/vitals' } },
      { id: 'maintenance', title: 'Keep the information useful', paragraphs: ['Set aside time to check the details that change. Treat search visibility as ongoing work, and avoid making promises about a specific ranking.'], list: ['9. Keep business details, project links and service information current.', '10. Review the questions people ask and improve the pages that answer them.'] },
    ],
  },
  'choosing-right-domain-name': {
    title: 'Choose a domain that feels like your business.', category: 'Strategy', cover: '/previews/snupibg.webp', coverAlt: 'SNUPIBG creator website from the Arlotech portfolio',
    introduction: 'A domain is a small part of your brand that people have to remember, type and share. Start with a name that feels clear when it is spoken as well as when it is written.',
    takeaway: 'A good shortlist survives a simple test: say it aloud, ask someone to type it, and see whether it still feels clear.',
    sections: [
      { id: 'say-it', title: 'Say it out loud', paragraphs: ['Imagine sharing the address at the end of a call. Does it need a long explanation? If you have to describe every spelling choice, the name may create unnecessary friction.', 'Try the name with someone who has not seen it written down. Their first attempt at typing it can be more useful than another hour of brainstorming.'] },
      { id: 'fit', title: 'Leave room for your work', paragraphs: ['Choose a name that fits the business you intend to build. A very narrow service name may feel limiting if your offer is likely to expand.', 'Make a short list and compare the names beside your logo, email address and social profiles. Look for a consistent identity rather than forcing a domain into a brand it does not suit.'] },
      { id: 'checks', title: 'Check before committing', paragraphs: ['Confirm availability with the registrar you plan to use, and review renewal terms as well as the first purchase price. A domain search is a practical check, not a guarantee that a name is free of other rights.', 'Keep the registration account and recovery details under your control. Record who is responsible for renewal so that the address remains part of the business.'] },
      { id: 'launch', title: 'Use it consistently', paragraphs: ['Once you choose the address, update the places customers already encounter you. Check profile links, email signatures, printed materials and contact information.', 'Use one preferred address when sharing the website. Include a simple redirect plan if an existing business is moving from another domain.'] },
    ],
  },
  'website-speed-matters': {
    title: 'A fast website starts with the design.', category: 'Development', cover: '/previews/recalro.webp', coverAlt: 'Recalro learning platform from the Arlotech portfolio',
    introduction: 'Images, animation and interactive features all deserve a place when they serve the experience. Decide what each element contributes, then measure what it costs the page to deliver.',
    takeaway: 'Keep the experience expressive and focused. Measure the important journeys, then improve the largest sources of delay.',
    sections: [
      { id: 'measure', title: 'Measure three different experiences', paragraphs: ['Core Web Vitals look at loading, responsiveness and visual stability through LCP, INP and CLS. These measures help separate a slow arrival from a delayed response or an unexpected shift on the screen.', 'Review available field data alongside controlled tests. A single test on a fast computer cannot describe every visitor’s experience.'], source: { label: 'web.dev: Web Vitals', href: 'https://web.dev/articles/vitals' } },
      { id: 'images', title: 'Give images a deliberate role', paragraphs: ['Choose images that explain the work. Prepare them at appropriate dimensions, and compare the exported result at its real display size.', 'Prioritise the image people see first. Reserve the space images need so that content does not jump when they arrive.'], source: { label: 'web.dev: Improving Core Web Vitals', href: 'https://web.dev/articles/top-cwv' } },
      { id: 'motion', title: 'Keep interactions responsive', paragraphs: ['Review every script and animation against its purpose. A transition can guide attention; several competing effects can make an ordinary action feel complicated.', 'Reduce unnecessary JavaScript and break up long work that prevents the page from responding. Give moving elements a calm resting state and respect reduced-motion preferences.'], source: { label: 'web.dev: Improving Core Web Vitals', href: 'https://web.dev/articles/top-cwv' } },
      { id: 'journey', title: 'Test the journey you care about', paragraphs: ['Open the homepage, navigate to a project and complete the contact flow. Check the same path on a phone, where the layout and interaction feel different.', 'Keep a record of the problem, the change and the result. This makes it easier to decide which improvements were useful and to notice regressions when new content is added.'] },
    ],
  },
  'ai-tools-every-entrepreneur-should-know': {
    title: 'Make AI useful in the work you already do.', category: 'Strategy', cover: '/previews/aurum.webp', coverAlt: 'Aurum project platform from the Arlotech portfolio',
    introduction: 'A practical way to approach AI is to start with one repeated task. Choose something with a clear input, a reviewable output and a result you can judge yourself.',
    takeaway: 'Choose one task, make the brief specific, and keep human review in the workflow.',
    sections: [
      { id: 'task', title: 'Choose a small, repeatable task', paragraphs: ['Start with work such as organising rough notes, creating a first outline or producing variations of copy you will edit. Keep the task narrow enough that you can tell whether the output helped.', 'Write down how you do it today. That gives you a useful comparison when you decide whether the new workflow is actually saving effort.'] },
      { id: 'brief', title: 'Give it the context it needs', paragraphs: ['Explain the audience, purpose and desired format. Include a short example of your preferred tone when the task involves writing.', 'Keep the brief focused on information the tool needs for the task. Review what you are sharing and the service’s data settings before adding private business or customer material.'] },
      { id: 'review', title: 'Build review into the process', paragraphs: ['Read the output as a draft. Check names, dates, links and factual claims against reliable sources before using it in customer-facing work.', 'Keep your own voice in the final version. Remove vague promises and add the details that only you know about your business or the project.'] },
      { id: 'keep', title: 'Keep what proves useful', paragraphs: ['Repeat the task a few times and compare the effort involved. Count the time spent correcting the output as part of the process.', 'Save the brief when it works well, and improve it when the same correction keeps appearing. A small reliable workflow can be more useful than a large collection of tools you rarely open.'] },
    ],
  },
  'website-project-brief-checklist': {
    title: 'What to Prepare Before Starting a Website Project', category: 'Web design', cover: '/previews/recalro.webp', coverAlt: 'Recalro learning platform from the Arlotech portfolio',
    introduction: 'You do not need a finished plan to speak with a web designer. A little context about your business, your customers and the change you want the website to make is enough to begin.',
    takeaway: 'Bring what you know, mark what is undecided, and use the first conversation to shape the scope together.',
    sections: [
      { id: 'audience-and-action', title: 'Know who the site is for', paragraphs: ['Describe the people you want to reach and what they need to understand. A service business, a photographer and an online store each need a different path through the site.', 'Choose the main action you want visitors to take. It might be requesting a quote, booking an appointment, exploring your work or buying a product.'] },
      { id: 'offer-and-pages', title: 'List the offer and essential pages', paragraphs: ['Write down the services or products the site needs to explain. Include the questions customers usually ask before they decide.', 'A rough page list is useful. It does not have to be final; the purpose is to surface what visitors need to find.'] },
      { id: 'content-and-assets', title: 'Gather the materials you already have', paragraphs: ['Collect your logo, brand colours, photographs, product details, service descriptions and contact information. Mark what still needs to be written or decided.', 'An honest inventory helps identify gaps early. You do not need to delay the conversation until every asset is ready.'] },
      { id: 'references', title: 'Share useful references', paragraphs: ['Bring examples of websites you like and describe what works for you on them. It may be the way a gallery is arranged, how a product is explained or how quickly you can find contact details.', 'Mention what you would avoid as well. The reason behind a preference is more useful than a link without context.'] },
      { id: 'scope-and-timing', title: 'Talk about budget and timing', paragraphs: ['If you know your budget range or preferred launch date, include it. Both are optional, and neither needs to be exact.', 'These details help shape a realistic scope and timeline. A clear proposal should set out what is included, the schedule, fees and any third-party costs before work begins.'] },
      { id: 'one-page-brief', title: 'Keep the first brief simple', paragraphs: ['A useful first brief can fit on one page: who the site is for, what it should help them do, what content you have and what questions you want to resolve together.', 'Bring what you know and mark what is still undecided. The first conversation can help turn the rough idea into a plan.'] },
    ],
  },
  'mistakes-to-avoid-launching-online-store': {
    title: 'Common Mistakes to Avoid When Launching an Online Store',
    category: 'E-Commerce',
    introduction: 'Avoid critical launch mistakes—from payment gateway friction and mobile UX oversights to logistics, inventory and SEO pitfalls.',
    takeaway: 'A dependable online store is built around a smooth customer journey: clear payments, usable mobile pages, honest delivery information, accurate stock and discoverable products.',
    sections: [
      { id: 'localized-payments', title: 'Ignoring Localized Payment Gateways and Currency Options', paragraphs: [
        'Checkout friction can stop a sale at the final step. Choose payment methods around the markets you actually serve. In Nigeria, customers may expect local card payments, bank transfers and USSD through providers such as Paystack or Flutterwave. For international customers, consider the payment methods and currencies they recognise.',
        'Test the complete payment journey with real devices and supported cards before launch. Make fees, currencies and payment outcomes clear, and provide a helpful recovery path when a transaction fails.'
      ] },
      { id: 'mobile-usability', title: 'Prioritizing Aesthetics Over Mobile Usability', paragraphs: [
        'A store can look impressive on a desktop and still be difficult to use on a phone. Check navigation, product filters, image galleries, cart controls and checkout buttons at common mobile widths.',
        'Keep tap targets comfortable, forms short, text readable and product images appropriately sized. Test the journey on a real mid-range phone and a slower connection, not only in a desktop preview.'
      ] },
      { id: 'logistics-fulfilment', title: 'Neglecting Logistics and Fulfillment Realities', paragraphs: [
        'A sale is not complete when a customer pays. Before launch, decide who packs orders, which delivery areas you serve, how shipping prices are calculated and how customers receive updates.',
        'Work with delivery partners who can meet the locations and timelines you advertise. Show shipping costs and realistic delivery windows before checkout so customers are not surprised by extra charges.'
      ] },
      { id: 'inventory', title: 'Weak Inventory and Stock Management', paragraphs: [
        'Selling an item that is already out of stock creates avoidable disappointment and support work. Keep product quantities accurate and make sure stock changes when orders are placed, cancelled or refunded.',
        'If you sell through more than one channel, choose a process or inventory tool that keeps those channels in sync. Test low-stock and out-of-stock states before the store goes live.'
      ] },
      { id: 'seo-discovery', title: 'Overlooking Basic SEO and Discovery Fundamentals', paragraphs: [
        'A new store does not automatically attract search traffic. Give important category and product pages descriptive titles, useful meta descriptions, readable URLs and meaningful image alt text.',
        'Make sure search engines can crawl the pages you want discovered, submit a current sitemap and link related products and categories clearly. Paid advertising can support discovery, but it should not replace a useful organic search foundation.'
      ] },
      { id: 'returns-refunds', title: 'Complicated Return and Refund Policies', paragraphs: [
        'Customers want to know what happens if an item arrives damaged, is the wrong size or is not what they expected. A hidden or confusing returns policy can make a first purchase feel risky.',
        'Publish clear information about eligibility, time limits, condition requirements, refund methods and how to contact support. Make the policy easy to find before customers pay.'
      ] },
      { id: 'conclusion', title: 'Conclusion', paragraphs: [
        'Launching a successful online store requires more than listing products. Plan payments, mobile usability, fulfilment, stock control, search visibility and customer policies before launch, then test the complete buying journey.',
        'Planning to launch an online store? Arlotech builds e-commerce websites for local and international markets. Get in touch to discuss your project.'
      ] }
    ],
  },
};

export const blogPosts = posts.map(post => {
  const article = articles[post.slug];
  const words = [article.introduction, article.takeaway, ...article.sections.flatMap(section => [section.title, ...section.paragraphs, ...(section.list || [])])].join(' ').split(/\s+/).length;
  return { ...post, ...article, author: 'Arlotech', readTime: `${Math.max(2, Math.ceil(words / 200))} min read`, updatedDate: 'December 11, 2026', source: 'fallback' };
});

export const blogCategories = ['All articles', 'Design', 'Development', 'Strategy'];
export const getBlogPost = slug => blogPosts.find(post => post.slug === slug);
