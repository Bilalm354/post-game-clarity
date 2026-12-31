import type { Metadata } from 'next';

/** The dashboard at its own address, to share on LinkedIn. Visitor counts are by path, so those visits show up separately. */
export { default } from '../page';

export const metadata: Metadata = {
  alternates: { canonical: 'https://post-game-clarity-alpha.vercel.app/' },
};
