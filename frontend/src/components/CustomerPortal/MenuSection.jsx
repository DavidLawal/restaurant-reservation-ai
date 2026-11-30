import React from 'react';
import { formatMoney } from '../../api';

const MenuSection = ({ menuItems, categories, filters, onFilterChange, onAddToCart }) => {
  return (
    <div className="menu-section">
      <div className="section-title-row">
        <h2 className="section-title">Our Menu</h2>
        <span className="muted small">{menuItems.length} {menuItems.length === 1 ? 'dish' : 'dishes'}</span>
      </div>

      <div className="filters">
        <label className="visually-hidden" htmlFor="menu-category">Category</label>
        <select id="menu-category" value={filters.category} onChange={(e) => onFilterChange('category', e.target.value)}>
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>

        <label className="visually-hidden" htmlFor="menu-search">Search the menu</label>
        <input
          id="menu-search"
          type="search"
          placeholder="Search dishes…"
          value={filters.search}
          onChange={(e) => onFilterChange('search', e.target.value)}
        />
      </div>

      {menuItems.length === 0 ? (
        <p className="empty-state">No dishes match your search.</p>
      ) : (
        <div className="menu-grid">
          {menuItems.map((item) => (
            <article key={item.id} className="menu-item">
              <div className="menu-item-head">
                <h3>{item.name}</h3>
                <span className="price">{formatMoney(item.price)}</span>
              </div>
              {item.category && <span className="tag">{item.category}</span>}
              {item.description && <p className="description">{item.description}</p>}
              <button onClick={() => onAddToCart(item)} className="btn btn-outline btn-block">
                Add to Cart
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

export default MenuSection;
