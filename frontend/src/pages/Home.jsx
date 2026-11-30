import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import Icon from '../components/common/Icon';

const FEATURES = [
  { icon: 'plate', title: 'The Menu', text: 'Browse our carefully crafted dishes and find your favourite.' },
  { icon: 'bag', title: 'Order Ahead', text: 'Order online and pick up your meal at the restaurant.' },
  { icon: 'calendar', title: 'Reservations', text: 'Book your table for any occasion in a few clicks.' },
  { icon: 'sparkle', title: 'AI Concierge', text: 'Ask about the menu or book a table just by chatting.' },
];

const Home = () => {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    api.get('/events')
      .then((all) => setEvents(all.filter((e) => new Date(e.event_date) > new Date())))
      .catch(() => setEvents([]));
  }, []);

  return (
    <div className="home-page">
      <section className="hero">
        <div className="hero-glow" aria-hidden="true" />
        <div className="container hero-content">
          <p className="eyebrow">Fine Dining Restaurant</p>
          <h1 className="hero-title">
            An evening <em>worth</em> remembering
          </h1>
          <p className="hero-lead">
            Experience fine dining with our exquisite menu and exceptional service.
          </p>
          <div className="cta-buttons">
            <Link to="/customer" className="btn btn-primary btn-lg">
              Browse Menu &amp; Order
            </Link>
            <Link to="/customer" state={{ tab: 'reservations' }} className="btn btn-outline btn-lg">
              Book a Table
            </Link>
          </div>
          <div className="hero-hours">
            <Icon name="clock" size={18} />
            <span>Open daily 10:00 – 22:00</span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-heading">
            <p className="eyebrow">What we offer</p>
            <h2>Dining, your way</h2>
          </div>
          <div className="features-grid">
            {FEATURES.map((f) => (
              <div key={f.title} className="feature-card">
                <span className="feature-icon"><Icon name={f.icon} size={26} /></span>
                <h3>{f.title}</h3>
                <p>{f.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {events.length > 0 && (
        <section className="section section-alt">
          <div className="container">
            <div className="section-heading">
              <p className="eyebrow">At the restaurant</p>
              <h2>Upcoming Events</h2>
            </div>
            <div className="events-grid">
              {events.map((event) => {
                const when = new Date(event.event_date);
                return (
                  <article key={event.id} className="event-card">
                    <div className="event-date" aria-hidden="true">
                      <span className="event-month">{when.toLocaleDateString(undefined, { month: 'short' })}</span>
                      <span className="event-day">{when.getDate()}</span>
                    </div>
                    <div className="event-body">
                      <h3>{event.title}</h3>
                      <p className="event-when">
                        <Icon name="clock" size={15} />
                        {when.toLocaleString(undefined, { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                      </p>
                      {event.description && <p className="event-description">{event.description}</p>}
                      <p className="event-seats">
                        <Icon name="users" size={15} />
                        <strong>{event.available_seats}</strong>&nbsp;of {event.capacity} seats left
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>
      )}

      <section className="section cta-band">
        <div className="container cta-band-inner">
          <div>
            <h2>Ready when you are</h2>
            <p className="muted">Reserve a table for up to 10 guests, any day from 10:00 to 21:00.</p>
          </div>
          <Link to="/customer" state={{ tab: 'reservations' }} className="btn btn-primary btn-lg">
            Reserve Now
          </Link>
        </div>
      </section>
    </div>
  );
};

export default Home;
