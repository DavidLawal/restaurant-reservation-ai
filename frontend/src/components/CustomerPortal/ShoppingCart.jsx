import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorText, formatMoney } from '../../api';
import { Alert } from '../common/Icon';

const ShoppingCart = ({ cart, canCheckout, onUpdateQuantity, onRemoveFromCart, onCheckout }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // This is only a preview. The backend works out the real total from the database prices.
  const cartTotal = cart.reduce((total, item) => total + Number(item.price) * item.quantity, 0);

  // On success the page switches to My Orders and shows the confirmation there;
  // on failure we stay here and show what went wrong.
  const handleCheckout = async () => {
    setError('');
    setBusy(true);
    try {
      await onCheckout();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <div className="cart-section">
      <h2 className="section-title">Your Cart</h2>
      {error && <Alert type="error">{error}</Alert>}

      {cart.length === 0 ? (
        <p className="empty-state">Your cart is empty. Add a dish from the menu to get started.</p>
      ) : (
        <>
          <div className="cart-items">
            {cart.map((item) => (
              <div key={item.id} className="cart-item">
                <div className="item-info">
                  <h5>{item.name}</h5>
                  <p>{formatMoney(item.price)} each</p>
                </div>
                <div className="quantity-controls">
                  <button onClick={() => onUpdateQuantity(item.id, item.quantity - 1)} aria-label={`One less ${item.name}`}>-</button>
                  <span>{item.quantity}</span>
                  <button onClick={() => onUpdateQuantity(item.id, item.quantity + 1)} aria-label={`One more ${item.name}`} disabled={item.quantity >= 20}>+</button>
                </div>
                <div className="item-total">{formatMoney(Number(item.price) * item.quantity)}</div>
                <button onClick={() => onRemoveFromCart(item.id)} className="btn btn-danger">
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="order-summary">
            <h4>Order Summary</h4>
            <div className="summary-line total">
              <span>Total (pickup):</span>
              <span>{formatMoney(cartTotal)}</span>
            </div>
          </div>

          <div className="cart-actions">
            {canCheckout ? (
              <button onClick={handleCheckout} className="btn btn-primary btn-lg" disabled={busy}>
                {busy ? 'Placing order…' : 'Place Pickup Order'}
              </button>
            ) : (
              <Alert type="info">
                <Link to="/login" state={{ from: '/customer' }}>Log in</Link> to place your order.
              </Alert>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ShoppingCart;
