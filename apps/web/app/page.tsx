import Link from 'next/link';
import { AppHeader, Container, Heading, Navigation } from './components/ui';
export default function Home() {
  return <><AppHeader /><Container id="content" size="reading" className="hero">
    <p className="eyebrow">GROUPOS</p><Heading>Less chasing. More doing.</Heading>
    <p className="lead">Coordinate outings, collect responses, and turn group decisions into a plan everyone can follow.</p>
    <Navigation aria-label="Get started"><Link className="button primary" href="/account">Sign in or create an organizer account</Link>
      <Link className="button" href="/dashboard">Open your organizer dashboard</Link></Navigation>
  </Container></>;
}
