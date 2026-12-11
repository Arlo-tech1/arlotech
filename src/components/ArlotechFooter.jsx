import PushpinTearFooter from './ui/pushpin-tear-footer';
import { contact } from '../content';
import './ArlotechFooter.css';

export function ArlotechFooter() {
  return <PushpinTearFooter
    className="arlotech-tear-footer"
    brand="Arlotech"
    name="Design & development"
    logo={null}
    brandLogo={<picture><source media="(prefers-reduced-motion: reduce)" srcSet="/logos/arlotech-mark.png" /><img src="/logos/arlotech-mark-animated.svg" alt="" width="1280" height="1280" loading="lazy" decoding="async" /></picture>}
    logoHref="/"
    email={contact.email}
    sheet="#006989"
    paper="#fafafa"
    sheetInk="#fafafa"
    paperInk="#121314"
    fontSans="var(--body)"
    height="clamp(820px, 95svh, 1080px)"
    newsletter={null}
    status={{ label: 'Let’s talk about your project', href: '/contact' }}
    mark="Lagos, Nigeria"
    timeZone="Africa/Lagos"
    timeLabel="LAGOS"
    socials={[
      { icon: 'mail', label: 'Email Arlotech', href: `mailto:${contact.email}` },
      { icon: 'chat', label: 'Talk on WhatsApp', href: contact.whatsapp },
      { icon: 'github', label: 'GitHub', href: 'https://github.com/Arlo-tech1' },
      { icon: 'linkedin', label: 'LinkedIn', href: 'https://www.linkedin.com/in/christopher-segun-648867406' },
      { icon: 'ig', label: 'Instagram', href: 'https://www.instagram.com/arlotechdigitalsolutions' },
      { icon: 'tiktok', label: 'TikTok', href: 'https://www.tiktok.com/@arlotech.com.ng' },
      { icon: 'x', label: 'X (Twitter)', href: 'https://x.com/arlotech_' },
      { icon: 'facebook', label: 'Facebook', href: 'https://www.facebook.com/share/19tXRXt13t/' },
      { icon: 'globe', label: 'Arlotech website', href: 'https://arlotech.com.ng' },
    ]}
    columns={[
      { title: 'Explore', links: [
        { label: 'Selected work', href: '/work' },
        { label: 'Services', href: '/services' },
        { label: 'Meet Arlo', href: '/about' },
        { label: 'Journal', href: '/blog' },
        { label: 'Leave a review', href: '/reviews' },
      ] },
      { title: 'The details', links: [
        { label: 'The process', href: '/process' },
        { label: 'Performance & security', href: '/infrastructure' },
        { label: 'Privacy', href: '/privacy' },
        { label: 'Terms', href: '/terms' },
        { label: 'Cookie settings', onClick: () => window.dispatchEvent(new CustomEvent('arlotech:cookie-settings')) },
      ] },
    ]}
    sideLinks={[]}
    chat={{ label: 'Say hello', href: contact.whatsapp }}
    copyright="© 2025 Arlotech."
    credit="Lagos · Working worldwide"
    handle={null}
  />;
}
