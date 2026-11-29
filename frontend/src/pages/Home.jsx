import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';

const formatEventDate = (value) =>
  new Date(value).toLocaleString(undefined, {
    weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });

const Home = () => {
  const [events, setEvents] = useState([]);

  useEffect(() => {
    api.get('/events')
      .then((all) => setEvents(all.filter((e) => new Date(e.event_date) > new Date())))
      .catch(() => setEvents([]));
  }, []);

  return (
    <div className="home-page">
      <div className="hero-section">
        <div className="container">
          <h2>Welcome to Our Restaurant</h2>
          <p>Experience fine dining with our exquisite menu and exceptional service</p>
          <div className="cta-buttons">
            <Link to="/customer" className="btn btn-primary">
              Browse Menu & Order
            </Link>
            <Link to="/customer" state={{ tab: 'reservations' }} className="btn btn-secondary">
              Book a Table
            </Link>
          </div>
        </div>
      </div>

      <div className="features-section">
        <div className="container">
          <div className="features-grid">
            <div className="feature-card">
              <h3>🍽️ Menu</h3>
              <p>Browse our carefully crafted menu</p>
            </div>
            <div className="feature-card">
              <h3>🛒 Order Online</h3>
              <p>Order ahead and pick up at the restaurant</p>
            </div>
            <div className="feature-card">
              <h3>📅 Reservations</h3>
              <p>Book your table for any occasion</p>
            </div>
            <div className="feature-card">
              <h3>🤖 AI Assistant</h3>
              <p>Ask about the menu or book a table by chatting</p>
            </div>
          </div>

          {events.length > 0 && (
            <section className="events-section">
              <h3>Upcoming Events</h3>
              <div className="events-grid">
                {events.map((event) => (
                  <div key={event.id} className="event-card">
                    <h4>{event.title}</h4>
                    <p className="muted">{formatEventDate(event.event_date)}</p>
                    {event.description && <p>{event.description}</p>}
                    <p><strong>{event.available_seats}</strong> of {event.capacity} seats left</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};

export default Home;
