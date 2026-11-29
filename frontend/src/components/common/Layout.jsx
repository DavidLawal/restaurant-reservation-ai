import React from 'react';
import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';

const navClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

const Layout = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  return (
    <div className="app">
      <header className="header">
        <div className="container">
          <h1>🍽️ Fine Dining Restaurant</h1>
          <nav className="nav">
            <NavLink to="/" end className={navClass}>Home</NavLink>
            <NavLink to="/customer" className={navClass}>Customer Portal</NavLink>
            {user?.role === 'admin' && (
              <NavLink to="/admin" className={navClass}>Admin Dashboard</NavLink>
            )}
            {user ? (
              <>
                <span className="nav-user">Hi, {user.name}</span>
                <button type="button" className="nav-link nav-button" onClick={handleLogout}>Log out</button>
              </>
            ) : (
              <NavLink to="/login" className={navClass}>Log in</NavLink>
            )}
          </nav>
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
