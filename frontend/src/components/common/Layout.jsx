import React, { useEffect, useState } from 'react';
import { Outlet, NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import Icon from './Icon';

const navClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  // When the page changes: close the phone menu and start at the top of the new page
  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="app">
      <header className="header">
        <div className="container header-inner">
          <Link to="/" className="brand" aria-label="Fine Dining Restaurant, home">
            <Icon name="plate" size={26} className="brand-icon" />
            <span className="brand-text">
              Fine Dining
              <small>Restaurant</small>
            </span>
          </Link>

          <button
            type="button"
            className="nav-toggle"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <Icon name={menuOpen ? 'close' : 'menu'} size={22} />
          </button>

          <nav id="main-nav" className={menuOpen ? 'nav open' : 'nav'}>
            <NavLink to="/" end className={navClass}>Home</NavLink>
            <NavLink to="/customer" className={navClass}>Menu &amp; Booking</NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navClass}>Dashboard</NavLink>
            )}
            <span className="nav-divider" aria-hidden="true" />
            {user ? (
              <>
                <span className="nav-user">Hi, {user.name}</span>
                <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>Log out</button>
              </>
            ) : (
              <NavLink to="/login" className="btn btn-primary btn-sm">Log in</NavLink>
            )}
          </nav>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span className="footer-brand">Fine Dining</span>
          <span>Open daily 10:00 – 22:00</span>
          <span>Reservations 10:00 – 21:00 · up to 10 guests</span>
        </div>
      </footer>
    </div>
  );
};

export default Layout;
