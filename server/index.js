import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Stripe from 'stripe';
import rateLimit from 'express-rate-limit';
import { User, Food, Order, connect } from './models.js';

for (const k of ['MONGO_URL', 'JWT_SECRET', 'STRIPE_SECRET_KEY']) if (!process.env[k]) throw new Error(`Missing ${k} in server/.env`);
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const app = express();
const fail = (res, code, message) => res.status(code).json({ message });
const markPaid = s => s.payment_status === 'paid' && Order.findByIdAndUpdate(s.metadata.orderId, { paid: true });

app.use(cors({ origin: [process.env.CLIENT_URL, process.env.ADMIN_URL] }));
app.post('/api/stripe/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET); }
  catch { return fail(res, 400, 'Bad signature'); }
  if (event.type.startsWith('checkout.session.')) await markPaid(event.data.object);
  res.json({ received: true });
});
app.use(express.json());
app.set('trust proxy', 1);
app.use(['/api/login', '/api/register'], rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, message: { message: 'Too many attempts. Try again in 15 minutes' } }));

const auth = async (req, res, next) => {
  try {
    const { id } = jwt.verify(req.headers.authorization?.split(' ')[1], process.env.JWT_SECRET);
    req.user = await User.findById(id);
  } catch {}
  req.user ? next() : fail(res, 401, 'Please log in again');
};
const admin = [auth, (req, res, next) => req.user.role === 'admin' ? next() : fail(res, 403, 'Admins only')];
const session = u => ({ token: jwt.sign({ id: u._id }, process.env.JWT_SECRET, { expiresIn: '7d' }), name: u.name, role: u.role });

app.post('/api/register', async (req, res) => {
  const name = String(req.body.name || '').trim(), email = String(req.body.email || '').trim().toLowerCase(), password = String(req.body.password || '');
  if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return fail(res, 400, 'Enter your name, a valid email and a password of 8+ characters');
  if (await User.exists({ email })) return fail(res, 409, 'That email already has an account');
  res.json(session(await User.create({ name, email, password: await bcrypt.hash(password, 12) })));
});
app.post('/api/login', async (req, res) => {
  const u = await User.findOne({ email: String(req.body.email || '').toLowerCase() });
  if (!u || !await bcrypt.compare(String(req.body.password || ''), u.password)) return fail(res, 401, 'Wrong email or password');
  res.json(session(u));
});

const fields = ({ name, description, category, image, price }) => ({ name, description, category, image, price });
app.get('/api/foods', async (req, res) => res.json(await Food.find().sort('category name')));
app.post('/api/foods', admin, async (req, res) => res.json(await Food.create(fields(req.body))));
app.put('/api/foods/:id', admin, async (req, res) => res.json(await Food.findByIdAndUpdate(req.params.id, fields(req.body), { runValidators: true, new: true })));
app.delete('/api/foods/:id', admin, async (req, res) => { await Food.findByIdAndDelete(req.params.id); res.json({}); });

app.post('/api/checkout', auth, async (req, res) => {
  const cart = req.body.cart || {};
  const foods = await Food.find({ _id: { $in: Object.keys(cart) } });
  // Prices always come from the database, never from the browser.
  const items = foods.map(f => ({ name: f.name, price: f.price, quantity: Number(cart[f._id]) }))
    .filter(i => Number.isInteger(i.quantity) && i.quantity > 0 && i.quantity <= 50);
  if (!items.length) return fail(res, 400, 'Your cart is empty');
  const lines = [...items, { name: 'Delivery', price: 2, quantity: 1 }];
  const order = await Order.create({ user: req.user._id, items, address: req.body.address, amount: lines.reduce((s, i) => s + Math.round(i.price * 100) * i.quantity, 0) / 100 });
  const s = await stripe.checkout.sessions.create({
    mode: 'payment', customer_email: req.user.email, metadata: { orderId: String(order._id) },
    line_items: lines.map(i => ({ quantity: i.quantity, price_data: { currency: 'usd', unit_amount: Math.round(i.price * 100), product_data: { name: i.name } } })),
    success_url: `${process.env.CLIENT_URL}/?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${process.env.CLIENT_URL}/?cancelled=1`
  });
  res.json({ url: s.url });
});
app.get('/api/verify/:id', auth, async (req, res) => {
  const s = await stripe.checkout.sessions.retrieve(req.params.id);
  await markPaid(s);
  res.json({ paid: s.payment_status === 'paid' });
});
app.get('/api/orders/mine', auth, async (req, res) => res.json(await Order.find({ user: req.user._id, paid: true }).sort('-createdAt')));
app.get('/api/orders', admin, async (req, res) => res.json(await Order.find({ paid: true }).populate('user', 'name email').sort('-createdAt')));
app.patch('/api/orders/:id', admin, async (req, res) => res.json(await Order.findByIdAndUpdate(req.params.id, { status: req.body.status }, { runValidators: true, new: true })));

app.use((err, req, res, next) => { console.error(err); fail(res, err.name === 'ValidationError' ? 400 : 500, err.name === 'ValidationError' ? 'Please check the form fields' : 'Something went wrong. Try again'); });
await connect();
app.listen(process.env.PORT || 4000, () => console.log('API ready'));
