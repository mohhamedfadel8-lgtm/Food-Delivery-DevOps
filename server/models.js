import 'dotenv/config';
import mongoose from 'mongoose';
import dns from 'node:dns';

dns.setServers(['8.8.8.8', '8.8.4.4']);

const { Schema, model } = mongoose;
const text = { type: String, required: true, trim: true };
export const User = model('User', new Schema({ name: text, email: { ...text, unique: true, lowercase: true }, password: text, role: { type: String, default: 'user' } }));
export const Food = model('Food', new Schema({ name: text, description: text, category: text, image: String, price: { type: Number, required: true, min: 0.5 } }));
export const Order = model('Order', new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User' }, items: [{ name: String, price: Number, quantity: Number }],
  amount: Number, address: { name: text, phone: text, street: text, city: text },
  paid: { type: Boolean, default: false }, status: { type: String, enum: ['Food Processing', 'Out for delivery', 'Delivered'], default: 'Food Processing' }
}, { timestamps: true }));
export const connect = () => mongoose.connect(process.env.MONGO_URL);
