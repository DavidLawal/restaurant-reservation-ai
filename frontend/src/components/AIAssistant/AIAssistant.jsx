import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { api, errorText } from '../../api';

const GREETING = {
  role: 'assistant',
  text: "Hello! I'm your restaurant assistant. Ask me about the menu, our hours, or book a table.",
};

const AIAssistant = ({ onBooked }) => {
  const { user } = useAuth();
  const [messages, setMessages] = useState([GREETING]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [recommendations, setRecommendations] = useState(null);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isLoading]);

  // Start a fresh conversation when a different person logs in
  useEffect(() => {
    setMessages([GREETING]);
    setRecommendations(null);
  }, [user?.id]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = input.trim();
    if (!text || isLoading) return;

    // Earlier turns (without the greeting or error notes) so the assistant remembers the
    // conversation; the server accepts the last 20 turns at most
    const history = messages
      .slice(1)
      .filter((m) => !m.error)
      .slice(-20)
      .map((m) => ({ role: m.role, content: m.text }));

    setMessages((prev) => [...prev, { role: 'user', text }]);
    setInput('');
    setIsLoading(true);

    try {
      const data = await api.post('/ai/chat', { message: text, history });
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
      if (data.bookedReservation) onBooked?.();
    } catch (err) {
      setMessages((prev) => [...prev, { role: 'assistant', text: `Sorry, something went wrong: ${errorText(err)}`, error: true }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGetRecommendations = async () => {
    setIsLoading(true);
    try {
      const data = await api.get('/ai/recommendations');
      setRecommendations(data.basedOn);
    } catch (err) {
      setRecommendations([]);
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="ai-assistant">
      <h3>🤖 AI Restaurant Assistant</h3>

      {!user ? (
        <div className="alert alert-info">
          <Link to="/login" state={{ from: '/customer' }}>Log in</Link> to chat with the assistant.
        </div>
      ) : (
        <>
          <div className="chat-container">
            <div className="chat-messages" aria-live="polite">
              {messages.map((message, index) => (
                <div key={index} className={`message ${message.role === 'user' ? 'user' : 'bot'}${message.error ? ' error' : ''}`}>
                  {message.text.split('\n').map((line, i) => (
                    <p key={i}>{line}</p>
                  ))}
                </div>
              ))}
              {isLoading && (
                <div className="message bot">
                  <div className="typing-indicator">Thinking…</div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form className="chat-input" onSubmit={handleSend}>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="e.g. Is there a table for 4 on Friday at 7?"
                maxLength={1000}
                disabled={isLoading}
                aria-label="Message the assistant"
              />
              <button type="submit" disabled={isLoading || !input.trim()}>Send</button>
            </form>
          </div>

          <div className="recommendations-section">
            <h4>Based on your past orders</h4>
            <button onClick={handleGetRecommendations} className="btn btn-secondary" disabled={isLoading}>
              Get Recommendations
            </button>
            {recommendations && (
              recommendations.length === 0 ? (
                <p className="muted">Order something first and we'll suggest favourites.</p>
              ) : (
                <div className="recommendations-list">
                  {recommendations.map((item, index) => (
                    <div key={`${item.id}-${index}`} className="recommendation-item">
                      {item.name}{item.description ? ` — ${item.description}` : ''}
                    </div>
                  ))}
                </div>
              )
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default AIAssistant;
