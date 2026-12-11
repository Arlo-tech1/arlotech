import { useId, useState } from 'react';
import { IconBrandReact, IconBrandNextjs, IconBrandTypescript, IconBrandTailwind, IconBrandVite, IconBrandVercel, IconBrandFigma } from '@tabler/icons-react';
import LogoLoop from './LogoLoop';
import './TechnologyLogos.css';

// Official technology identities rendered with the existing Tabler icon package.
// The animation component is the LogoLoop source supplied by the user.
const technologies = [
  { title: 'React', href: 'https://react.dev/', icon: IconBrandReact },
  { title: 'Next.js', href: 'https://nextjs.org/', icon: IconBrandNextjs },
  { title: 'TypeScript', href: 'https://www.typescriptlang.org/', icon: IconBrandTypescript },
  { title: 'Tailwind CSS', href: 'https://tailwindcss.com/', icon: IconBrandTailwind },
  { title: 'Vite', href: 'https://vite.dev/', icon: IconBrandVite },
  { title: 'Vercel', href: 'https://vercel.com/', icon: IconBrandVercel },
  { title: 'Figma', href: 'https://www.figma.com/', icon: IconBrandFigma },
];
const logos = technologies.map(({ icon: Icon, ...item }) => ({ ...item, node: <Icon size={34} stroke={1.6} aria-hidden="true" /> }));

export function TechnologyLogos({ paused, showControl = true }) {
  const [localPaused, setLocalPaused] = useState(false);
  const loopId = useId();
  const isPaused = paused ?? localPaused;
  return <div className="technology-loop">
    <div id={loopId}>
      <LogoLoop logos={logos} speed={isPaused ? 0 : 48} hoverSpeed={0} direction="left" logoHeight={34} gap={54} labels="inline" scaleOnHover fadeOutWidth={0.07} intro={false} ariaLabel="Technology toolkit" />
    </div>
    {showControl && <button type="button" className="technology-loop-toggle" aria-pressed={isPaused} aria-controls={loopId} onClick={() => setLocalPaused(!localPaused)}>{isPaused ? 'Resume animation' : 'Pause animation'}<span aria-hidden="true">{isPaused ? '▷' : 'Ⅱ'}</span></button>}
  </div>;
}
