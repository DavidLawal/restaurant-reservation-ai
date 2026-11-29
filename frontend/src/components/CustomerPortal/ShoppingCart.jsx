import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { errorText, formatMoney } from '../../api';

const ShoppingCart = ({ cart, canCheckout, onUpdateQuantity, onRemoveFromCart, onCheckout }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // This is only a preview. The backend works out the real total from the database prices.
  const cartTotal = cart.reduce((total, item) => total + Number(item.price) * item.quantity, 0);

  const handleCheckout = async () => {
    setError('');
    setSuccess('');
    setBusy(true);
    try {
      const result = await onCheckout();
      setSuccess(`Order #${result.orderId} placed! Total ${formatMoney(result.totalPrice)}. Pick it up in 15-20 minutes.`);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cart-section">
      <h3>Shopping Cart</h3>
      {success && <div className="alert alert-success">{success}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {cart.length === 0 ? (
        !success && <p>Your cart is empty</p>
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
              <button onClick={handleCheckout} className="btn btn-primary" disabled={busy}>
                {busy ? 'Placing order…' : 'Place Pickup Order'}
              </button>
            ) : (
              <div className="alert alert-info">
                <Link to="/login" state={{ from: '/customer' }}>Log in</Link> to place your order.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ShoppingCart;
