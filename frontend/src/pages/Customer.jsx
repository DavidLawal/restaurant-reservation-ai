import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { useAuth } from '../auth/AuthContext';
import { api, errorText, formatMoney } from '../api';
import AIAssistant from '../components/AIAssistant/AIAssistant';
import { MenuSection, ShoppingCart, ReservationForm } from '../components/CustomerPortal';
import { Alert } from '../components/common/Icon';

const LoginPrompt = ({ what }) => (
  <Alert type="info">
    <Link to="/login" state={{ from: '/customer' }}>Log in</Link> to {what}.
  </Alert>
);

const Customer = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [activeTab, setActiveTab] = useState(location.state?.tab || 'menu');

  const [menu, setMenu] = useState([]);
  const [menuError, setMenuError] = useState('');
  const [cart, setCart] = useLocalStorage('cart', []);
  const [orders, setOrders] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [filters, setFilters] = useState({ category: 'all', search: '' });
  const [orderNotice, setOrderNotice] = useState('');

  useEffect(() => {
    api.get('/menu').then(setMenu).catch((err) => setMenuError(errorText(err)));
  }, []);

  // Drop cart items that are no longer on the menu, and keep prices up to date
  useEffect(() => {
    if (menu.length === 0) return;
    setCart((prev) =>
      prev
        .map((item) => {
          const current = menu.find((m) => m.id === item.id);
          return current ? { ...current, quantity: item.quantity } : null;
        })
        .filter(Boolean)
    );
  }, [menu, setCart]);

  const loadMyData = useCallback(() => {
    if (!user) {
      setOrders([]);
      setReservations([]);
      return;
    }
    api.get('/orders').then(setOrders).catch(() => setOrders([]));
    api.get('/reservations').then(setReservations).catch(() => setReservations([]));
  }, [user]);

  useEffect(loadMyData, [loadMyData]);

  const categories = useMemo(() => {
    // Build the filter from the real data, treating "Main" and "main" as the same
    const byKey = new Map();
    for (const item of menu) {
      if (item.category) byKey.set(item.category.toLowerCase(), item.category);
    }
    return [...byKey.entries()].map(([value, label]) => ({ value, label }));
  }, [menu]);

  const filteredMenu = useMemo(() => {
    const search = filters.search.trim().toLowerCase();
    return menu.filter((item) => {
      const categoryMatch = filters.category === 'all' || item.category?.toLowerCase() === filters.category;
      const searchMatch = !search ||
        item.name.toLowerCase().includes(search) ||
        (item.description || '').toLowerCase().includes(search);
      return categoryMatch && searchMatch;
    });
  }, [menu, filters]);

  const addToCart = (item) => {
    setCart((prev) => {
      const existing = prev.find((cartItem) => cartItem.id === item.id);
      if (existing) {
        return prev.map((cartItem) =>
          cartItem.id === item.id ? { ...cartItem, quantity: Math.min(cartItem.quantity + 1, 20) } : cartItem
        );
      }
      return [...prev, { ...item, quantity: 1 }];
    });
  };

  const removeFromCart = (itemId) => setCart((prev) => prev.filter((item) => item.id !== itemId));

  const updateQuantity = (itemId, newQuantity) => {
    if (newQuantity < 1) return removeFromCart(itemId);
    setCart((prev) =>
      prev.map((item) => (item.id === itemId ? { ...item, quantity: Math.min(newQuantity, 20) } : item))
    );
  };

  const handleCheckout = async () => {
    const result = await api.post('/orders', {
      items: cart.map((item) => ({ menu_item_id: item.id, quantity: item.quantity })),
    });
    setCart([]);
    loadMyData();
    // Show the confirmation on the My Orders tab, where checkout takes you
    setOrderNotice(`Order #${result.orderId} placed! Total ${formatMoney(result.totalPrice)}. Pick it up in 15-20 minutes.`);
    setActiveTab('orders');
    return result;
  };

  const openTab = (tab) => {
    setOrderNotice('');
    setActiveTab(tab);
  };

  const handleReservation = async (reservation) => {
    const result = await api.post('/reservations', reservation);
    loadMyData();
    return result;
  };

  const cartCount = cart.reduce((n, item) => n + item.quantity, 0);

  return (
    <div className="customer-portal">
      <div className="container">
        <header className="page-header">
          <p className="eyebrow">Menu &amp; Booking</p>
          <h1>{user ? `Welcome, ${user.name}` : 'Our Menu'}</h1>
          <p className="muted">Order for pickup, reserve a table, or ask our AI concierge.</p>
        </header>

        <div className="customer-layout">
          <div className="ai-sidebar">
            <AIAssistant onBooked={loadMyData} />
          </div>

          <div className="main-content">
            <div className="tabs">
              <button className={activeTab === 'menu' ? 'tab active' : 'tab'} onClick={() => openTab('menu')}>
                Menu
              </button>
              <button className={activeTab === 'cart' ? 'tab active' : 'tab'} onClick={() => openTab('cart')}>
                Cart ({cartCount})
              </button>
              <button className={activeTab === 'orders' ? 'tab active' : 'tab'} onClick={() => openTab('orders')}>
                My Orders{user ? ` (${orders.length})` : ''}
              </button>
              <button className={activeTab === 'reservations' ? 'tab active' : 'tab'} onClick={() => openTab('reservations')}>
                Reservations
              </button>
            </div>

            {activeTab === 'menu' && (
              <>
                {menuError && <Alert type="error">Couldn't load the menu: {menuError}</Alert>}
                <MenuSection
                  menuItems={filteredMenu}
                  categories={categories}
                  filters={filters}
                  onFilterChange={(type, value) => setFilters((prev) => ({ ...prev, [type]: value }))}
                  onAddToCart={addToCart}
                />
              </>
            )}

            {activeTab === 'cart' && (
              <ShoppingCart
                cart={cart}
                canCheckout={Boolean(user)}
                onUpdateQuantity={updateQuantity}
                onRemoveFromCart={removeFromCart}
                onCheckout={handleCheckout}
              />
            )}

            {activeTab === 'orders' && (
              <div className="orders-section">
                <h2 className="section-title">My Orders</h2>
                {orderNotice && <Alert type="success" onClose={() => setOrderNotice('')}>{orderNotice}</Alert>}
                {!user ? (
                  <LoginPrompt what="see your orders" />
                ) : orders.length === 0 ? (
                  <p className="empty-state">No orders yet. Your pickup orders will show up here.</p>
                ) : (
                  <div className="orders-list">
                    {orders.map((order) => (
                      <div key={order.id} className="order-card">
                        <div className="order-header">
                          <h4>Order #{order.id}</h4>
                          <span className={`status ${order.status}`}>{order.status}</span>
                        </div>
                        <div className="order-details">
                          <p><strong>Placed:</strong> {new Date(order.created_at).toLocaleString()}</p>
                          <p><strong>Items:</strong> {order.items.map((i) => `${i.name} (x${i.quantity})`).join(', ')}</p>
                          <p><strong>Total:</strong> {formatMoney(order.total_price)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {activeTab === 'reservations' && (
              user
                ? <ReservationForm reservations={reservations} onSubmit={handleReservation} />
                : <div className="orders-section"><LoginPrompt what="book a table" /></div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Customer;
