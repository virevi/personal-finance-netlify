require('dotenv').config();
const serverless = require('serverless-http');
const express = require('express');
const { PrismaClient } = require('@prisma/client');
const cors = require('cors');

const prisma = new PrismaClient();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Get all accounts
app.get('/accounts', async (req, res) => {
  try {
    const accounts = await prisma.account.findMany({
      orderBy: [{ type: 'asc' }, { name: 'asc' }]
    });
    
    // Calculate current balance for each account
    const accountsWithBalances = await Promise.all(
      accounts.map(async (account) => {
        const transactions = await prisma.transaction.findMany({
          where: { accountId: account.id }
        });
        
        const balance = transactions.reduce((sum, t) => sum + t.amountCents, account.openingBalance);
        
        return {
          ...account,
          currentBalance: balance,
          formattedBalance: (balance / 100).toFixed(2)
        };
      })
    );
    
    res.json(accountsWithBalances);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch accounts' });
  }
});

// Get single account
app.get('/accounts/:id', async (req, res) => {
  try {
    const account = await prisma.account.findUnique({
      where: { id: req.params.id }
    });
    
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }
    
    const transactions = await prisma.transaction.findMany({
      where: { accountId: req.params.id }
    });
    
    const balance = transactions.reduce((sum, t) => sum + t.amountCents, account.openingBalance);
    
    res.json({
      ...account,
      currentBalance: balance,
      formattedBalance: (balance / 100).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch account' });
  }
});

// Create new account
app.post('/accounts', async (req, res) => {
  try {
    const { name, type, institution, openingBalance, currency = 'USD' } = req.body;
    
    if (!name || !type) {
      return res.status(400).json({ error: 'Name and type are required' });
    }
    
    const openingBalanceCents = Math.round((openingBalance || 0) * 100);
    
    const account = await prisma.account.create({
      data: { name, type, institution, openingBalance: openingBalanceCents, currency }
    });
    
    res.status(201).json({
      ...account,
      currentBalance: account.openingBalance,
      formattedBalance: (account.openingBalance / 100).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create account' });
  }
});

// Update account
app.put('/accounts/:id', async (req, res) => {
  try {
    const { name, type, institution, currency, status } = req.body;
    
    const account = await prisma.account.update({
      where: { id: req.params.id },
      data: { name, type, institution, currency, status }
    });
    
    res.json(account);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update account' });
  }
});

// Delete account
app.delete('/accounts/:id', async (req, res) => {
  try {
    const transactionCount = await prisma.transaction.count({
      where: { accountId: req.params.id }
    });
    
    if (transactionCount > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete account with existing transactions' 
      });
    }
    
    await prisma.account.delete({
      where: { id: req.params.id }
    });
    
    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete account' });
  }
});

module.exports.handler = serverless(app);
