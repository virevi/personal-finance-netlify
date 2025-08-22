require('dotenv').config();
const serverless = require('serverless-http');
const express = require('express');
const { PrismaClient } = require('@prisma/client');
const cors = require('cors');

const prisma = new PrismaClient();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Get all transactions
app.get('/transactions', async (req, res) => {
  try {
    const { accountId, limit = 50, offset = 0 } = req.query;
    
    const where = accountId ? { accountId } : {};
    
    const transactions = await prisma.transaction.findMany({
      where,
      include: {
        account: { select: { name: true, type: true } },
        payee: { select: { name: true } },
        category: { select: { name: true } }
      },
      orderBy: { date: 'desc' },
      take: parseInt(limit),
      skip: parseInt(offset)
    });
    
    const total = await prisma.transaction.count({ where });
    
    res.json({
      transactions: transactions.map(t => ({
        ...t,
        formattedAmount: (t.amountCents / 100).toFixed(2)
      })),
      total,
      hasMore: total > parseInt(offset) + parseInt(limit)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
});

// Get single transaction
app.get('/transactions/:id', async (req, res) => {
  try {
    const transaction = await prisma.transaction.findUnique({
      where: { id: req.params.id },
      include: {
        account: true,
        payee: true,
        category: true
      }
    });
    
    if (!transaction) {
      return res.status(404).json({ error: 'Transaction not found' });
    }
    
    res.json({
      ...transaction,
      formattedAmount: (transaction.amountCents / 100).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch transaction' });
  }
});

// Create new transaction
app.post('/transactions', async (req, res) => {
  try {
    const { accountId, date, payeeName, memo, amount, categoryName, cleared = false } = req.body;
    
    if (!accountId || !date || !amount) {
      return res.status(400).json({ 
        error: 'Account ID, date, and amount are required' 
      });
    }
    
    const amountCents = Math.round(amount * 100);
    
    // Find or create payee
    let payee = null;
    if (payeeName) {
      payee = await prisma.payee.upsert({
        where: { normalizedName: payeeName.toLowerCase().trim() },
        update: {},
        create: { 
          name: payeeName, 
          normalizedName: payeeName.toLowerCase().trim() 
        }
      });
    }
    
    // Find or create category
    let category = null;
    if (categoryName) {
      category = await prisma.category.upsert({
        where: { name: categoryName },
        update: {},
        create: { name: categoryName }
      });
    }
    
    const transaction = await prisma.transaction.create({
      data: {
        accountId,
        date: new Date(date),
        payeeId: payee?.id,
        memo,
        amountCents,
        categoryId: category?.id,
        cleared
      },
      include: {
        account: { select: { name: true } },
        payee: { select: { name: true } },
        category: { select: { name: true } }
      }
    });
    
    res.status(201).json({
      ...transaction,
      formattedAmount: (transaction.amountCents / 100).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create transaction' });
  }
});

// Update transaction
app.put('/transactions/:id', async (req, res) => {
  try {
    const { date, payeeName, memo, amount, categoryName, cleared } = req.body;
    
    const updateData = {
      date: date ? new Date(date) : undefined,
      memo,
      amountCents: amount ? Math.round(amount * 100) : undefined,
      cleared
    };
    
    // Handle payee
    if (payeeName) {
      const payee = await prisma.payee.upsert({
        where: { normalizedName: payeeName.toLowerCase().trim() },
        update: {},
        create: { 
          name: payeeName, 
          normalizedName: payeeName.toLowerCase().trim() 
        }
      });
      updateData.payeeId = payee.id;
    }
    
    // Handle category
    if (categoryName) {
      const category = await prisma.category.upsert({
        where: { name: categoryName },
        update: {},
        create: { name: categoryName }
      });
      updateData.categoryId = category.id;
    }
    
    // Remove undefined values
    Object.keys(updateData).forEach(key => 
      updateData[key] === undefined && delete updateData[key]
    );
    
    const transaction = await prisma.transaction.update({
      where: { id: req.params.id },
      data: updateData,
      include: {
        account: { select: { name: true } },
        payee: { select: { name: true } },
        category: { select: { name: true } }
      }
    });
    
    res.json({
      ...transaction,
      formattedAmount: (transaction.amountCents / 100).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update transaction' });
  }
});

// Delete transaction
app.delete('/transactions/:id', async (req, res) => {
  try {
    await prisma.transaction.delete({
      where: { id: req.params.id }
    });
    
    res.json({ message: 'Transaction deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete transaction' });
  }
});

module.exports.handler = serverless(app);
