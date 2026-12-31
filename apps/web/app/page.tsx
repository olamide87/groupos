import Link from 'next/link';
import { AppHeader, Container, Navigation } from './components/ui';
import './landing.css';

const signup = '/account?mode=signup';
const steps = [
  ['Create your event', 'Give your plan a name. Save a draft while the date and location are still up in the air.'],
  ['Invite your group', 'Open the event and share a private link with each friend. They can RSVP without an account.'],
  ['Decide together', 'Poll your group on dates, budgets and activities. See where votes are split and who still needs to respond.'],
];

function Example() {
  return <aside className="sample" aria-label="Example event">
    <svg viewBox="0 0 480 164" aria-hidden="true">
      <rect width="480" height="164" fill="#ffe7bf"/>
      <circle cx="318" cy="79" r="49" fill="#efa350"/>
      <path fill="#90b9a8" d="M0 58L66 32 170 84 230 48 310 104 420 53 480 77V164H0Z"/>
      <path fill="#397e73" d="M0 85L72 56 152 101 222 81 300 117 480 65V164H0Z"/>
      <path fill="#9ed9cb" d="M0 114H480V164H0Z"/>
      <path fill="#fff1c9" d="M264 115h105l-66 5 48 4-62 5 36-6z"/>
      <path fill="#104e48" d="M0 70L173 122 0 145ZM480 76L372 120 480 130Z"/>
      {[20,54,82,425,460].map((x,i)=><path key={x} transform={`translate(${x} 113) scale(${[1,.78,.55,.58,.95][i]})`} fill="#143e39" d="M0-96L-17-50H-10L-24-18H-14L-28 6H28L14-18H24L10-50H17Z"/>)}
      <path d="M188 36q8-2 13 5 4-8 13-8m9-12q6-1 10 4 3-6 10-6" fill="none" stroke="#142d2a" strokeWidth="3"/>
    </svg>
    <div className="sample-body">
      <small className="eyebrow">EXAMPLE EVENT</small>
      <h2>Lakeside weekend</h2>
      <p>6 going &middot; 2 maybe &middot; 2 awaiting replies</p>
      <strong>Which weekend works?</strong>
      {['June 12-14', 'June 19-21'].map((date,i)=><div className="sample-vote" key={date}>
        <span>{date}</span><span>{i ? 4 : 7} votes</span>
        <progress aria-label={date} value={i ? 4 : 7} max={10}/>
      </div>)}
    </div>
  </aside>;
}

export default function Home() {
  return <div className="landing">
    <AppHeader subtitle="Group planning"><Navigation aria-label="Organizer account">
      <Link href="/account">Sign in</Link><Link className="button" href={signup}>Create account</Link>
    </Navigation></AppHeader>
    <Container id="content">
      <section className="pitch">
        <div>
          <h1>Less chasing. <span>More doing.</span></h1>
          <p className="lead">Bring your people, plans and decisions together in one place.</p>
          <Navigation aria-label="Get started">
            <Link className="button primary" href={signup}>Start planning <span aria-hidden="true">&rarr;</span></Link>
            <a href="#how">See how it works</a>
          </Navigation>
          <p className="muted">Invited to a plan? Use your personal link. No guest account needed.</p>
        </div>
        <Example />
      </section>
      <section id="how" tabIndex={-1}>
        <h2>From group chat to a plan</h2>
        <p>For birthday dinners, weekend trips and the next family reunion.</p>
        <ol>{steps.map(([title,copy],i)=><li key={title}><span aria-hidden="true">0{i+1}</span><h3>{title}</h3><p>{copy}</p></li>)}</ol>
      </section>
      <section className="closing"><h2>What will you plan first?</h2><Link className="button" href={signup}>Create your organizer account</Link></section>
    </Container>
    <footer className="container"><strong>GroupOS</strong><Link href="/dashboard">Open your organizer dashboard</Link></footer>
  </div>;
}
