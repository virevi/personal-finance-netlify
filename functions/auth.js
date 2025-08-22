require('dotenv').config();
const serverless = require('serverless-http');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const { PrismaClient } = require('@prisma/client');
const cors = require('cors');

const prisma = new PrismaClient();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
app.use(session({
  secret: process.env.SESSION_SECRET || 'change-this',
  resave: false,
  saveUninitialized: false,
  cookie: { secure: false, httpOnly: true }
}));

function validatePassword(p) {
  if (!p || p.length < 8) return 'Password must be ≥8 characters';
  if (p.length > 128) return 'Password must be ≤128 characters';
  return null;
}

app.post('/auth/setup', async (req, res) => {
  const { password } = req.body;
  const err = validatePassword(password);
  if (err) return res.status(400).json({ error: err });
  if (await prisma.user.count()) return res.status(400).json({ error: 'Already set up' });
  const hash = await bcrypt.hash(password, 12);
  await prisma.user.create({ data: { passwordHash: hash } });
  req.session.userId = 1;
  res.json({ message: 'Setup OK' });
});

app.post('/auth/login', async (req, res) => {
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: 'Password required' });
  const user = await prisma.user.findFirst();
  if (!user) return res.status(401).json({ error: 'Setup first' });
  if (!await bcrypt.compare(password, user.passwordHash)) return res.status(401).json({ error: 'Invalid password' });
  req.session.userId = user.id;
  res.json({ message: 'Login OK' });
});

app.get('/auth/status', (req, res) => {
  res.json({ authenticated: !!req.session.userId });
});

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('connect.sid');
    res.json({ message: 'Logged out' });
  });
});

module.exports.handler = serverless(app);