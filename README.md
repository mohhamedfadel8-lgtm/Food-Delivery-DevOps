# Tomato
Needs Node 20+, MongoDB (local or Atlas) and a Stripe **test** secret key.

    cp server/.env.example server/.env    # fill in values
    npm install
    npm run seed                          # admin account + sample dishes
    npm run dev

Customer: http://localhost:5173 · Admin: http://localhost:5174 · API: port 4000
Test card: 4242 4242 4242 4242, any future date and CVC.

## Deploy
- API: web service, build `npm install`, start `npm start -w server`, env vars from `server/.env.example`.
- `client` and `admin`: two static sites, set `VITE_API_URL`, build `npm run build -w client` (or `admin`), publish `<app>/dist`.
- Set `CLIENT_URL` and `ADMIN_URL` to the deployed origins (no trailing slash).
- Add a Stripe webhook to `/api/stripe/webhook` for `checkout.session.completed` and `checkout.session.async_payment_succeeded`; put its secret in `STRIPE_WEBHOOK_SECRET`.
