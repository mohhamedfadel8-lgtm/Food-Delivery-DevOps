import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from '../shared/api';
import '../shared/style.css';

const read = k => JSON.parse(localStorage.getItem(k) || 'null');
function App() {
  const [foods, setFoods] = useState(null), [cart, setCart] = useState(read('cart') || {}), [user, setUser] = useState(read('user'));
  const [page, setPage] = useState('menu'), [cat, setCat] = useState('All'), [q, setQ] = useState(''), [note, setNote] = useState('');
  const [orders, setOrders] = useState([]), [signup, setSignup] = useState(false), [busy, setBusy] = useState(false);
  const run = async fn => { setBusy(true); try { await fn(); } catch (e) { setNote(e.message); if (e.message === 'Please log in again') logout(); } setBusy(false); };
  const logout = () => { localStorage.removeItem('token'); localStorage.removeItem('user'); setUser(null); setPage('login'); };
  const showOrders = () => run(async () => { setOrders(await api('/orders/mine')); setPage('orders'); });

  useEffect(() => {
    run(async () => setFoods(await api('/foods')));
    const p = new URLSearchParams(location.search), id = p.get('session_id');
    if (p.get('cancelled')) setNote('Payment cancelled. Your cart is still here.');
    if (id) run(async () => {
      if ((await api('/verify/' + encodeURIComponent(id))).paid) { setCart({}); setNote('Payment received. Order placed.'); await showOrders(); }
      else setNote('Payment not completed');
    });
    history.replaceState(null, '', '/');
  }, []);
  useEffect(() => localStorage.setItem('cart', JSON.stringify(cart)), [cart]);
  useEffect(() => { if (note) { const t = setTimeout(() => setNote(''), 4000); return () => clearTimeout(t); } }, [note]);

  const add = (id, n) => setCart(c => { const next = { ...c, [id]: Math.min(50, (c[id] || 0) + n) }; if (next[id] < 1) delete next[id]; return next; });
  const inCart = (foods || []).filter(f => cart[f._id]);
  const subtotal = inCart.reduce((s, f) => s + f.price * cart[f._id], 0);
  const shown = page === 'cart' ? inCart : (foods || []).filter(f => (cat === 'All' || f.category === cat) && f.name.toLowerCase().includes(q.toLowerCase()));

  const sign = e => { e.preventDefault(); const body = Object.fromEntries(new FormData(e.target)); run(async () => {
    const d = await api(signup ? '/register' : '/login', 'POST', body);
    localStorage.setItem('token', d.token); localStorage.setItem('user', JSON.stringify(d)); setUser(d); setPage(inCart.length ? 'cart' : 'menu'); setNote(`Welcome, ${d.name}`);
  }); };
  const checkout = e => { e.preventDefault(); const address = Object.fromEntries(new FormData(e.target)); run(async () => { location.href = (await api('/checkout', 'POST', { cart: Object.fromEntries(inCart.map(f => [f._id, cart[f._id]])), address })).url; }); };

  return <>
    <header><b>Tomato</b>
      <button onClick={() => setPage('menu')}>Menu</button>
      <button onClick={() => setPage('cart')}>Cart ({inCart.reduce((s, f) => s + cart[f._id], 0)})</button>
      {user ? <><button onClick={showOrders}>My orders</button><button onClick={logout}>Log out</button></> : <button onClick={() => setPage('login')}>Log in</button>}
    </header>
    <main>
      {page === 'menu' && <><h1>What are you hungry for?</h1>
        <input aria-label="Search dishes" placeholder="Search dishes" value={q} onChange={e => setQ(e.target.value)} />
        <div className="bar">{['All', ...new Set((foods || []).map(f => f.category))].map(c => <button key={c} className={c === cat ? 'on' : ''} onClick={() => setCat(c)}>{c}</button>)}</div></>}
      {page === 'cart' && <h1>Your cart</h1>}
      {(page === 'menu' || page === 'cart') && <>
        {!foods ? <p>{busy ? 'Loading menu…' : 'The menu could not load. Refresh to try again.'}</p> : !shown.length && <p>{page === 'cart' ? 'Your cart is empty. Add a dish from the menu.' : 'No dishes match. Try another search or category.'}</p>}
        {shown.map(f => <div className="row" key={f._id}>
          {f.image ? <img src={f.image} alt={f.name} /> : <span className="ph">🍅</span>}
          <div className="info"><strong>{f.name}</strong><div>{f.description}</div>${f.price.toFixed(2)}</div>
          {cart[f._id] ? <span><button aria-label={`Remove one ${f.name}`} onClick={() => add(f._id, -1)}>−</button> {cart[f._id]} <button aria-label={`Add one ${f.name}`} onClick={() => add(f._id, 1)}>+</button></span>
            : <button className="primary" onClick={() => { add(f._id, 1); setNote(`${f.name} added to cart`); }}>Add to cart</button>}
        </div>)}</>}
      {page === 'cart' && inCart.length > 0 && <>
        <p>Subtotal ${subtotal.toFixed(2)}, delivery $2.00<br /><strong>Total ${(subtotal + 2).toFixed(2)}</strong></p>
        {user ? <form onSubmit={checkout}>{[['name', 'Full name'], ['phone', 'Phone'], ['street', 'Street address'], ['city', 'City']].map(([n, l]) => <input key={n} name={n} placeholder={l} aria-label={l} required />)}<button className="primary" disabled={busy}>Pay with Stripe</button></form>
          : <button className="primary" onClick={() => setPage('login')}>Log in to check out</button>}</>}
      {page === 'login' && <><h1>{signup ? 'Create account' : 'Log in'}</h1>
        <form onSubmit={sign}>{signup && <input name="name" placeholder="Name" required />}<input name="email" type="email" placeholder="Email" required /><input name="password" type="password" placeholder="Password" minLength="8" required />
          <button className="primary" disabled={busy}>{signup ? 'Create account' : 'Log in'}</button></form>
        <p><button onClick={() => setSignup(!signup)}>{signup ? 'I already have an account' : 'Create a new account'}</button></p></>}
      {page === 'orders' && <><h1>My orders</h1><button onClick={showOrders}>Refresh status</button>
        {!orders.length && <p>No orders yet.</p>}
        {orders.map(o => <div className="row" key={o._id}><div className="info">{o.items.map(i => `${i.name} × ${i.quantity}`).join(', ')}<div>{new Date(o.createdAt).toLocaleString()}</div></div><b>${o.amount.toFixed(2)}</b><span>{o.status}</span></div>)}</>}
    </main>
    {note && <div className="toast" role="status">{note}</div>}
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
