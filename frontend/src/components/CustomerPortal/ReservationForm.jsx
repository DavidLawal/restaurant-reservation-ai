import React, { useState } from 'react';
import { errorText } from '../../api';
import Icon, { Alert } from '../common/Icon';

// Today's date as YYYY-MM-DD in local time, for the date picker's minimum
const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// "2026-12-05" -> "Sat, Dec 5, 2026" without any time-zone shifting
const formatDate = (ymd) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

const ReservationForm = ({ reservations, onSubmit }) => {
  const [form, setForm] = useState({ date: '', time: '19:00', party_size: 2 });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      // HTML number inputs give text, so turn party_size into a real number for the backend
      await onSubmit({ date: form.date, time: form.time, party_size: Number(form.party_size) });
      setSuccess(`Table booked for ${form.party_size} on ${formatDate(form.date)} at ${form.time}.`);
      setForm((prev) => ({ ...prev, date: '' }));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const update = (field) => (e) => setForm((prev) => ({ ...prev, [field]: e.target.value }));

  return (
    <div className="reservation-section">
      <div className="reservation-form">
        <h2 className="section-title">Reserve a Table</h2>
        <p className="muted form-intro">Bookings from 10:00 to 21:00, for up to 10 guests.</p>
        {success && <Alert type="success">{success}</Alert>}
        {error && <Alert type="error">{error}</Alert>}
        <form onSubmit={handleSubmit}>
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="res-date">Date</label>
              <input id="res-date" type="date" min={todayLocal()} value={form.date} onChange={update('date')} required />
            </div>
            <div className="form-group">
              <label htmlFor="res-time">Time</label>
              <input id="res-time" type="time" min="10:00" max="21:00" step="900" value={form.time} onChange={update('time')} required />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="res-size">Number of guests</label>
            <input id="res-size" type="number" min="1" max="10" value={form.party_size} onChange={update('party_size')} required />
            <small className="hint">For more than 10 guests, please call us.</small>
          </div>
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={busy}>
            {busy ? 'Booking…' : 'Book Table'}
          </button>
        </form>
      </div>

      <div className="reservation-list">
        <h2 className="section-title">Your Reservations</h2>
        {reservations.length === 0 ? (
          <p className="empty-state">No reservations yet. Your bookings will show up here.</p>
        ) : (
          reservations.map((r) => {
            const [y, m, d] = r.date.split('-').map(Number);
            const day = new Date(y, m - 1, d);
            return (
              <div key={r.id} className="reservation-item">
                <div className="event-date small-date" aria-hidden="true">
                  <span className="event-month">{day.toLocaleDateString(undefined, { month: 'short' })}</span>
                  <span className="event-day">{d}</span>
                </div>
                <div className="reservation-details">
                  <p className="reservation-when">{formatDate(r.date)} · {r.time}</p>
                  <p className="muted small">
                    <Icon name="users" size={14} /> {r.party_size} {r.party_size === 1 ? 'guest' : 'guests'}
                  </p>
                </div>
                <span className={`status ${r.status}`}>{r.status}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export default ReservationForm;
