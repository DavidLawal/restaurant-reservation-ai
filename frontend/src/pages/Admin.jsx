import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api, errorText, formatMoney } from '../api';
import { Alert } from '../components/common/Icon';

const ORDER_STATUSES = ['pending', 'preparing', 'ready', 'delivered', 'cancelled'];
const RESERVATION_STATUSES = ['pending', 'confirmed', 'seated', 'completed', 'cancelled'];
const EMPTY_ITEM = { name: '', category: '', price: '', description: '', available: true };

const sameLocalDay = (a, b) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);

const Admin = () => {
  const [menuItems, setMenuItems] = useState([]);
  const [orders, setOrders] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [activeTab, setActiveTab] = useState('menu');
  const [notice, setNotice] = useState(null); // { type: 'error' | 'success', text }

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [m, o, r] = await Promise.all([api.get('/menu/all'), api.get('/orders'), api.get('/reservations')]);
      setMenuItems(m);
      setOrders(o);
      setReservations(r);
    } catch (err) {
      setNotice({ type: 'error', text: `Couldn't load dashboard data: ${errorText(err)}` });
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  const stats = useMemo(() => {
    const today = new Date();
    const counted = orders.filter((o) => o.status !== 'cancelled');
    const qtyByItem = new Map();
    for (const order of counted) {
      for (const line of order.items) {
        qtyByItem.set(line.name, (qtyByItem.get(line.name) || 0) + line.quantity);
      }
    }
    const popular = [...qtyByItem.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      todayOrders: orders.filter((o) => sameLocalDay(new Date(o.created_at), today)).length,
      totalRevenue: counted.reduce((sum, o) => sum + Number(o.total_price), 0),
      totalOrders: orders.length,
      popularItem: popular ? popular[0] : 'No data',
    };
  }, [orders]);

  const categories = useMemo(
    () => [...new Set(menuItems.map((i) => i.category).filter(Boolean))],
    [menuItems]
  );

  const openForm = (item) => {
    setFormError('');
    if (item) {
      setEditingId(item.id);
      setForm({
        name: item.name,
        category: item.category || '',
        price: String(item.price),
        description: item.description || '',
        available: Boolean(item.available),
      });
    } else {
      setEditingId(null);
      setForm(EMPTY_ITEM);
    }
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingId(null);
    setForm(EMPTY_ITEM);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    setSaving(true);
    const body = {
      name: form.name,
      price: Number(form.price), // inputs give text; the backend wants a number
      available: form.available,
      ...(form.category.trim() && { category: form.category.trim() }),
      ...(form.description.trim() && { description: form.description.trim() }),
    };
    try {
      if (editingId) {
        await api.patch(`/menu/${editingId}`, body);
      } else {
        await api.post('/menu', body);
      }
      closeForm();
      setNotice({ type: 'success', text: `"${body.name}" saved.` });
      loadAll();
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`Delete "${item.name}"? This can't be undone.`)) return;
    try {
      await api.delete(`/menu/${item.id}`);
      setNotice({ type: 'success', text: `"${item.name}" deleted.` });
      loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: errorText(err) });
    }
  };

  const updateStatus = async (kind, id, status) => {
    try {
      await api.patch(`/${kind}/${id}`, { status });
      loadAll();
    } catch (err) {
      setNotice({ type: 'error', text: errorText(err) });
    }
  };

  return (
    <div className="admin-dashboard">
      <div className="container">
        <header className="page-header">
          <p className="eyebrow">Admin</p>
          <h1>Dashboard</h1>
          <p className="muted">Manage the menu, orders and reservations.</p>
        </header>

        {notice && (
          <Alert type={notice.type} onClose={() => setNotice(null)}>{notice.text}</Alert>
        )}

        <div className="stats-grid">
          <div className="stat-card"><h3>Today's Orders</h3><p className="stat-number">{stats.todayOrders}</p></div>
          <div className="stat-card"><h3>Total Revenue</h3><p className="stat-number">{formatMoney(stats.totalRevenue)}</p></div>
          <div className="stat-card"><h3>Total Orders</h3><p className="stat-number">{stats.totalOrders}</p></div>
          <div className="stat-card"><h3>Popular Item</h3><p className="stat-number">{stats.popularItem}</p></div>
        </div>

        <div className="tabs">
          <button className={activeTab === 'menu' ? 'tab active' : 'tab'} onClick={() => setActiveTab('menu')}>Menu Management</button>
          <button className={activeTab === 'orders' ? 'tab active' : 'tab'} onClick={() => setActiveTab('orders')}>Order Management ({orders.length})</button>
          <button className={activeTab === 'reservations' ? 'tab active' : 'tab'} onClick={() => setActiveTab('reservations')}>Reservation Management ({reservations.length})</button>
        </div>

        {activeTab === 'menu' && (
          <div className="admin-section">
            <div className="section-header">
              <h3>Menu Items</h3>
              <button onClick={() => openForm(null)} className="btn btn-primary">Add New Item</button>
            </div>

            {showForm && (
              <div className="modal-overlay" role="dialog" aria-modal="true" aria-labelledby="menu-form-title">
                <div className="modal">
                  <h4 id="menu-form-title">{editingId ? 'Edit' : 'Add'} Menu Item</h4>
                  {formError && <Alert type="error">{formError}</Alert>}
                  <form onSubmit={handleSave}>
                    <div className="form-group">
                      <label htmlFor="item-name">Name</label>
                      <input id="item-name" type="text" maxLength={100} value={form.name}
                        onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="item-category">Category</label>
                      <input id="item-category" type="text" list="category-options" maxLength={50} value={form.category}
                        onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} />
                      <datalist id="category-options">
                        {categories.map((c) => <option key={c} value={c} />)}
                      </datalist>
                    </div>
                    <div className="form-group">
                      <label htmlFor="item-price">Price</label>
                      <input id="item-price" type="number" step="0.01" min="0.01" value={form.price}
                        onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))} required />
                    </div>
                    <div className="form-group">
                      <label htmlFor="item-description">Description</label>
                      <textarea id="item-description" value={form.description}
                        onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} />
                    </div>
                    <div className="form-group checkbox-row">
                      <label>
                        <input type="checkbox" checked={form.available}
                          onChange={(e) => setForm((p) => ({ ...p, available: e.target.checked }))} />
                        {' '}Show on the customer menu
                      </label>
                    </div>
                    <div className="form-actions">
                      <button type="submit" className="btn btn-primary" disabled={saving}>
                        {saving ? 'Saving…' : editingId ? 'Update Item' : 'Add Item'}
                      </button>
                      <button type="button" onClick={closeForm} className="btn btn-ghost">Cancel</button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            <div className="menu-items-admin">
              {menuItems.length === 0 && <p>No menu items yet</p>}
              {menuItems.map((item) => (
                <div key={item.id} className={`admin-menu-item${item.available ? '' : ' unavailable'}`}>
                  <div className="item-info">
                    <h4>{item.name} {!item.available && <span className="status cancelled">hidden</span>}</h4>
                    <p>{formatMoney(item.price)}{item.category ? ` • ${item.category}` : ''}</p>
                    {item.description && <p>{item.description}</p>}
                  </div>
                  <div className="item-actions">
                    <button onClick={() => openForm(item)} className="btn btn-outline btn-sm">Edit</button>
                    <button onClick={() => handleDelete(item)} className="btn btn-danger btn-sm">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === 'orders' && (
          <div className="admin-section">
            <h3>Order Management</h3>
            <div className="orders-list">
              {orders.length === 0 ? (
                <p>No orders yet</p>
              ) : (
                orders.map((order) => (
                  <div key={order.id} className="order-item">
                    <div className="order-header">
                      <h4>Order #{order.id} — {order.customer_name}</h4>
                      <span className={`status ${order.status}`}>{order.status}</span>
                    </div>
                    <div className="order-details">
                      <p><strong>Items:</strong> {order.items.map((i) => `${i.name} (x${i.quantity})`).join(', ')}</p>
                      <p><strong>Total:</strong> {formatMoney(order.total_price)}</p>
                      <p><strong>Placed:</strong> {new Date(order.created_at).toLocaleString()}</p>
                    </div>
                    <div className="order-actions">
                      <label className="visually-hidden" htmlFor={`order-status-${order.id}`}>Status</label>
                      <select id={`order-status-${order.id}`} value={order.status}
                        onChange={(e) => updateStatus('orders', order.id, e.target.value)}>
                        {ORDER_STATUSES.map((s) => <option key={s} value={s}>{capitalize(s)}</option>)}
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'reservations' && (
          <div className="admin-section">
            <h3>Reservation Management</h3>
            <div className="reservations-list">
              {reservations.length === 0 ? (
                <p>No reservations yet</p>
              ) : (
                reservations.map((r) => (
                  <div key={r.id} className="reservation-item">
                    <div className="reservation-info">
                      <h4>Reservation #{r.id} — {r.customer_name}</h4>
                      <p><strong>Date:</strong> {r.date} at {r.time}</p>
                      <p><strong>Guests:</strong> {r.party_size}</p>
                    </div>
                    <div className="reservation-actions">
                      <label className="visually-hidden" htmlFor={`res-status-${r.id}`}>Status</label>
                      <select id={`res-status-${r.id}`} value={r.status}
                        onChange={(e) => updateStatus('reservations', r.id, e.target.value)}>
                        {RESERVATION_STATUSES.map((s) => <option key={s} value={s}>{capitalize(s)}</option>)}
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Admin;
