import bcrypt from 'bcryptjs';
import { User, Food, connect } from './models.js';
const { ADMIN_EMAIL: email, ADMIN_PASSWORD: pw } = process.env;
if (!email || !pw || pw.length < 8) throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of 8+ characters');
await connect();
await User.findOneAndUpdate({ email: email.toLowerCase() }, { name: 'Admin', role: 'admin', password: await bcrypt.hash(pw, 12) }, { upsert: true });
if (!await Food.countDocuments()) await Food.insertMany([['Greek salad','Salad',12],['Paneer roll','Rolls',9],['Club sandwich','Sandwich',11],['Tomato pasta','Pasta',14],['Veg noodles','Noodles',10],['Chocolate cake','Cake',7]]
  .map(([name, category, price]) => ({ name, category, price, description: `Freshly made ${name.toLowerCase()}.` })));
console.log('Seeded'); process.exit();
