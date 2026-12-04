import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowRight,
  Brain,
  CalendarDays,
  Check,
  ChevronRight,
  HeartPulse,
  Hospital,
  Leaf,
  ShieldCheck,
  Stethoscope,
  UsersRound,
  Wind,
} from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Brightward Clinic Flow | Modern care, connected" },
      {
        name: "description",
        content:
          "A clearer, more connected way for clinic teams to manage the journey around every patient.",
      },
      { property: "og:title", content: "Brightward Clinic Flow | Modern care, connected" },
      {
        property: "og:description",
        content:
          "A clearer, more connected way for clinic teams to manage the journey around every patient.",
      },
    ],
  }),
  component: Index,
});

export function Index() {
  return (
    <main className="landing-page" id="top">
      <header className="landing-header">
        <a className="landing-brand" href="#top" aria-label="Brightward Clinic Flow home">
          <span className="landing-brand-mark" aria-hidden="true">
            <Leaf size={24} strokeWidth={2} />
          </span>
          <span className="landing-brand-name">
            Brightward<span>Clinic Flow</span>
          </span>
        </a>

        <nav className="landing-nav" aria-label="Main navigation">
          <a className="landing-nav-active" href="#top">
            Home
          </a>
          <a href="#about">About</a>
          <a href="#services">Platform</a>
          <a href="#team">Care teams</a>
          <a href="/login">Staff sign in</a>
        </nav>

        <a className="landing-header-cta" href="/app">
          Open workspace <ArrowRight size={16} aria-hidden="true" />
        </a>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <p className="landing-eyebrow">
            <span className="landing-eyebrow-icon">
              <HeartPulse size={15} />
            </span>
            Modern care, a brighter tomorrow
          </p>
          <h1>
            Better care
            <br />
            for a <span>healthier</span>
            <br />
            clinic.
          </h1>
          <p className="landing-hero-description">
            A clearer, more connected way to manage every visit — so your team can spend less time
            chasing details and more time caring for people.
          </p>
          <div className="landing-hero-actions">
            <a className="landing-button landing-button-primary" href="#services">
              Explore the platform <ArrowRight size={17} aria-hidden="true" />
            </a>
            <a className="landing-play-link" href="#about">
              <span className="landing-play-icon" aria-hidden="true">
                <ArrowRight size={15} />
              </span>
              <span>Our approach</span>
            </a>
          </div>
          <p className="landing-hero-caption">
            Thoughtfully designed for the people behind every visit.
          </p>
        </div>

        <div className="landing-hero-visual" aria-label="Illustration of connected clinic care">
          <div className="landing-hero-blob landing-hero-blob-back" />
          <div className="landing-hero-blob landing-hero-blob-front" />
          <div className="landing-orbit landing-orbit-one" />
          <div className="landing-orbit landing-orbit-two" />
          <div className="landing-hero-cross cross-one">+</div>
          <div className="landing-hero-cross cross-two">+</div>

          <div className="landing-care-illustration" aria-hidden="true">
            <div className="landing-care-illustration-halo" />
            <div className="landing-care-illustration-core">
              <div className="landing-care-mark">
                <HeartPulse size={54} strokeWidth={1.5} />
              </div>
              <div className="landing-care-ring ring-one" />
              <div className="landing-care-ring ring-two" />
              <span className="landing-care-node node-one">
                <Check size={14} />
              </span>
              <span className="landing-care-node node-two">
                <UsersRound size={14} />
              </span>
              <span className="landing-care-node node-three">
                <CalendarDays size={14} />
              </span>
            </div>
            <span className="landing-care-illustration-caption">Care, connected</span>
          </div>

          <div className="landing-hero-floating-card landing-expertise-card">
            <span className="landing-floating-icon">
              <UsersRound size={18} />
            </span>
            <span>
              <strong>Every role matters</strong>
              <small>One team, one shared view</small>
            </span>
          </div>
          <div className="landing-hero-floating-card landing-priority-card">
            <span className="landing-priority-check">
              <ShieldCheck size={18} />
            </span>
            <span>
              <strong>People come first</strong>
              <small>Designed around each visit</small>
            </span>
          </div>
          <span className="landing-visual-note">A brighter way to care</span>
        </div>
      </section>

      <section className="landing-services section-wrap" id="services">
        <div className="landing-section-heading">
          <div>
            <p className="landing-eyebrow">One connected experience</p>
            <h2>
              Every part of care,
              <br />
              working better together.
            </h2>
          </div>
          <p>
            From the first hello to the next appointment, bring the everyday essentials of clinic
            care into a clearer flow.
          </p>
        </div>

        <div className="landing-service-grid">
          <article className="landing-service-card service-mint">
            <div className="landing-service-art art-brain">
              <Brain size={54} strokeWidth={1.5} />
            </div>
            <span className="landing-service-arrow">
              <ArrowRight size={16} />
            </span>
            <h3>Patient records</h3>
            <p>Keep important patient details together and easy for your team to find.</p>
            <a href="#about" aria-label="Learn about patient records">
              <ChevronRight size={18} />
            </a>
          </article>
          <article className="landing-service-card service-blue">
            <div className="landing-service-art art-heart">
              <HeartPulse size={54} strokeWidth={1.5} />
            </div>
            <span className="landing-service-arrow">
              <ArrowRight size={16} />
            </span>
            <h3>Appointments</h3>
            <p>Make the day&apos;s schedule easier to see, manage, and keep moving.</p>
            <a href="#about" aria-label="Learn about appointments">
              <ChevronRight size={18} />
            </a>
          </article>
          <article className="landing-service-card service-sand">
            <div className="landing-service-art art-lungs">
              <Wind size={54} strokeWidth={1.5} />
            </div>
            <span className="landing-service-arrow">
              <ArrowRight size={16} />
            </span>
            <h3>Queue management</h3>
            <p>Help every patient and care team member know what comes next.</p>
            <a href="#about" aria-label="Learn about queue management">
              <ChevronRight size={18} />
            </a>
          </article>
          <article className="landing-service-card service-cream">
            <div className="landing-service-art art-stethoscope">
              <Stethoscope size={54} strokeWidth={1.5} />
            </div>
            <span className="landing-service-arrow">
              <ArrowRight size={16} />
            </span>
            <h3>Connected teams</h3>
            <p>Give every role a shared view of the work that keeps care flowing.</p>
            <a href="#team" aria-label="Learn about connected care teams">
              <ChevronRight size={18} />
            </a>
          </article>
        </div>
      </section>

      <section className="landing-about section-wrap" id="about">
        <div className="landing-about-visual" aria-label="Illustration of a modern clinic">
          <div className="landing-about-sun" />
          <div className="landing-about-cloud cloud-one" />
          <div className="landing-about-cloud cloud-two" />
          <div className="landing-hospital-building">
            <div className="landing-hospital-roof" />
            <div className="landing-hospital-sign">
              <Leaf size={17} />
              <span>Brightward</span>
            </div>
            <div className="landing-hospital-windows">
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className="landing-hospital-entrance">
              <span />
            </div>
          </div>
          <div className="landing-about-tag">
            <span>
              <Hospital size={19} />
            </span>
            <strong>Care that keeps moving</strong>
          </div>
          <span className="landing-about-ground" />
        </div>

        <div className="landing-about-copy">
          <p className="landing-eyebrow">A little about Brightward</p>
          <h2>
            Modern clinic care
            <br />
            for a <span>healthier future.</span>
          </h2>
          <p>
            Great care is a team effort. Brightward Clinic Flow brings patient registration,
            appointments, and the day&apos;s queue into one connected experience — giving clinic
            teams more clarity at every step.
          </p>
          <a className="landing-button landing-button-primary" href="#team">
            Meet the care teams <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="landing-values section-wrap" id="team">
        <div className="landing-values-intro">
          <p className="landing-eyebrow">Why Brightward</p>
          <h2>
            Care that feels
            <br />
            more connected.
          </h2>
          <p>
            We focus on the things that matter on a busy clinic day: clear information, thoughtful
            tools, and people working together.
          </p>
        </div>
        <article className="landing-value">
          <span className="landing-value-icon value-mint">
            <UsersRound size={20} />
          </span>
          <h3>Made for teams</h3>
          <p>Tools that support the different roles behind every visit.</p>
        </article>
        <article className="landing-value">
          <span className="landing-value-icon value-blue">
            <CalendarDays size={20} />
          </span>
          <h3>Clear by design</h3>
          <p>Everyday clinic work, organized into a simpler flow.</p>
        </article>
        <article className="landing-value">
          <span className="landing-value-icon value-peach">
            <HeartPulse size={20} />
          </span>
          <h3>Patient-first</h3>
          <p>A connected experience built around each person&apos;s journey.</p>
        </article>
        <article className="landing-value">
          <span className="landing-value-icon value-lilac">
            <ShieldCheck size={20} />
          </span>
          <h3>Thoughtful care</h3>
          <p>Designed to help teams stay present for the people they serve.</p>
        </article>
      </section>

      <section className="landing-cta-wrap section-wrap" id="contact">
        <div className="landing-cta">
          <div className="landing-cta-brandmark">
            <Leaf size={35} />
          </div>
          <div className="landing-cta-title">
            <span>Your clinic.</span>
            <span>In a clearer flow.</span>
          </div>
          <div className="landing-cta-divider" />
          <p>Take the next step toward a more connected clinic day.</p>
          <a className="landing-button landing-button-light" href="#services">
            Explore Brightward <ArrowRight size={17} aria-hidden="true" />
          </a>
          <span className="landing-cta-decoration cta-decoration-one" />
          <span className="landing-cta-decoration cta-decoration-two" />
        </div>
      </section>

      <footer className="landing-footer section-wrap">
        <a className="landing-brand" href="#top" aria-label="Brightward Clinic Flow home">
          <span className="landing-brand-mark" aria-hidden="true">
            <Leaf size={22} />
          </span>
          <span className="landing-brand-name">
            Brightward<span>Clinic Flow</span>
          </span>
        </a>
        <p>Thoughtful tools for the work behind every visit.</p>
        <a className="landing-back-top" href="#top">
          Back to top ↑
        </a>
      </footer>
    </main>
  );
}
