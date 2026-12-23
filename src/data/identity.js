export const founderId = 'https://arlotech.com.ng/about#christopher-segun';
export const businessId = 'https://arlotech.com.ng/#business';
export const founderPortrait = Object.freeze({
  src: '/portraits/arlo-christopher-20261223.jpg',
  width: 1086,
  height: 1448,
});
export const founderPortraitUrl = new URL(founderPortrait.src, founderId).href;
export const founderDescription = 'Christopher Segun, known as Arlo, is a frontend developer, visual designer and founder of Arlotech based in Nigeria. He studies Mechanical Engineering at Ekiti State University and builds websites, Shopify stores and digital products.';

export function identityGraph(path = '/') {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Person', '@id': founderId, name: 'Christopher Segun',
        alternateName: ['Arlo', 'Christopher Segun Ekundayo'],
        url: 'https://arlotech.com.ng/about',
        image: founderPortraitUrl,
        description: founderDescription,
        jobTitle: ['Frontend Developer', 'Visual Designer', 'Founder of Arlotech'],
        worksFor: { '@id': businessId },
        affiliation: { '@type': 'CollegeOrUniversity', name: 'Ekiti State University' },
        sameAs: ['https://www.linkedin.com/in/christopher-segun-648867406'],
        mainEntityOfPage: { '@id': 'https://arlotech.com.ng/about#profile' },
      },
      {
        '@type': 'ProfessionalService', '@id': businessId, name: 'Arlotech',
        url: 'https://arlotech.com.ng/', founder: { '@id': founderId },
        sameAs: [
          'https://github.com/Arlo-tech1',
          'https://www.instagram.com/arlotechdigitalsolutions',
          'https://www.tiktok.com/@arlotech.com.ng',
          'https://x.com/arlotech_',
          'https://www.facebook.com/share/19tXRXt13t/',
        ],
      },
      ...(path === '/about' ? [{
        '@type': 'ProfilePage', '@id': 'https://arlotech.com.ng/about#profile',
        url: 'https://arlotech.com.ng/about',
        name: 'Christopher Segun, known as Arlo | Founder of Arlotech',
        description: founderDescription, mainEntity: { '@id': founderId },
      }] : []),
    ],
  };
}

export function articleAuthor(name) {
  if (!name || name === 'Arlotech') return { '@type': 'Organization', '@id': businessId, name: 'Arlotech' };
  if (/^Christopher Segun(?: Ekundayo)?$/i.test(name) || name === 'Arlo') {
    return { '@type': 'Person', '@id': founderId, name: 'Christopher Segun', url: 'https://arlotech.com.ng/about' };
  }
  return { '@type': 'Person', name };
}
