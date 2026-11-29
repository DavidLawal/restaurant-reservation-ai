import React from 'react';
import { formatMoney } from '../../api';

const MenuSection = ({ menuItems, categories, filters, onFilterChange, onAddToCart }) => {
  return (
    <div className="menu-section">
      <h2>Our Menu</h2>

      <div className="filters">
        <select value={filters.category} onChange={(e) => onFilterChange('category', e.target.value)}>
          <option value="all">All Categories</option>
          {categories.map((c) => (
            <option key={c.value} value={c.value}>{c.label}</option>
          ))}
        </select>

        <input
          type="text"
          placeholder="Search menu..."
          value={filters.search}
          onChange={(e) => onFilterChange('search', e.target.value)}
        />
      </div>

      {menuItems.length === 0 ? (
        <p className="muted">No dishes match.</p>
      ) : (
        <div className="menu-grid">
          {menuItems.map((item) => (
            <div key={item.id} className="menu-item">
              <h4>{item.name}</h4>
              <div className="price">{formatMoney(item.price)}</div>
              {item.category && <span className="dietary-tag">{item.category}</span>}
              {item.description && <p className="description">{item.description}</p>}
              <button onClick={() => onAddToCart(item)} className="btn btn-primary">
                Add to Cart
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MenuSection;
