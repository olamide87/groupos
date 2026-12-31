import type { ReactNode } from 'react';
import './design-system.css';

export const metadata = { title: 'GroupOS', description: 'Less chasing. More doing. Bring your people, plans and decisions together in one place.', icons: { icon: '/group.svg' } };
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
