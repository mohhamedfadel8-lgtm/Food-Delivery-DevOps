import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from '../shared/api';
import '../shared/style.css';

function App() {
  const [authed, setAuthed] = useState(!!localStorage.getItem('token'));
  const [tab, setTab] = useState('orders'), [list, setList] = useState([]), [edit, setEdit] = useState(null), [note, setNote] = useState('');
  const logout = () => { localStorage.removeItem('token'); setAuthed(false); };
  const run = async fn => { try { await fn(); } catch (e) { setNote(e.message); if (/log in again|Admins only/.test(e.message)) logout(); } };
  const load = () => run(async () => setList(await api('/' + tab)));
  useEffect(() => { setList([]); if (authed) load(); }, [tab, authed]);
  const values = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.target)); };

  const login = e => { const body = values(e); run(async () => {
    const d = await api('/login', 'POST', body);
    if (d.role !== 'admin') return setNote('This account is not an admin');
    localStorage.setItem('token', d.token); setNote(''); setAuthed(true);
  }); };
  const save = e => { const body = values(e), form = e.target; run(async () => {
    await api('/foods' + (edit ? '/' + edit._id : ''), edit ? 'PUT' : 'POST', body);
    form.reset(); setEdit(null); setNote('Product saved'); await load();
  }); };

  return <>
    <header><b>Tomato admin</b>{authed && <><button onClick={() => setTab('orders')}>Orders</button><button onClick={() => setTab('foods')}>Products</button><button onClick={logout}>Log out</button></>}</header>
    <main>
      {!authed ? <form onSubmit={login}><input name="email" type="email" placeholder="Admin email" required /><input name="password" type="password" placeholder="Password" required /><button className="primary">Log in</button></form>
      : tab === 'orders' ? <><h1>Paid orders</h1><button onClick={load}>Refresh</button>{!list.length && <p>No paid orders yet.</p>}
        {list.map(o => o.items && <div className="row" key={o._id}>
          <div className="info"><strong>{o.items.map(i => `${i.name} × ${i.quantity}`).join(', ')}</strong><div>{o.address.name}, {o.address.phone}<br />{o.address.street}, {o.address.city}<br />{o.user?.email}</div></div>
          <b>${o.amount.toFixed(2)}</b>
          <select aria-label="Order status" value={o.status} onChange={e => run(async () => { await api('/orders/' + o._id, 'PATCH', { status: e.target.value }); setNote('Status updated'); await load(); })}>
            {['Food Processing', 'Out for delivery', 'Delivered'].map(s => <option key={s}>{s}</option>)}</select>
        </div>)}</>
      : <><h1>Products</h1>
        <form key={edit?._id || 'new'} onSubmit={save}>
          {[['name', 'Name'], ['description', 'Description'], ['category', 'Category'], ['price', 'Price (USD)'], ['image', 'Image URL (optional)']].map(([n, l]) =>
            <input key={n} name={n} aria-label={l} placeholder={l} defaultValue={edit?.[n]} required={n !== 'image'} type={n === 'price' ? 'number' : 'text'} step="0.01" min="0.5" />)}
          <button className="primary">{edit ? 'Save changes' : 'Add product'}</button>{edit && <button type="button" onClick={() => setEdit(null)}>Cancel edit</button>}
        </form>
        {list.map(f => f.category && <div className="row" key={f._id}><div className="info"><strong>{f.name}</strong><div>{f.category}, ${f.price.toFixed(2)}</div></div>
          <button onClick={() => { setEdit(f); scrollTo(0, 0); }}>Edit</button>
          <button onClick={() => confirm(`Delete ${f.name}?`) && run(async () => { await api('/foods/' + f._id, 'DELETE'); await load(); })}>Delete</button></div>)}</>}
    </main>
    {note && <div className="toast" role="status" onClick={() => setNote('')}>{note} ✕</div>}
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
