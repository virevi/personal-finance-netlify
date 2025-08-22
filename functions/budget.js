require('dotenv').config();
const serverless = require('serverless-http');
const express = require('express');
const { PrismaClient } = require('@prisma/client');
const cors = require('cors');

const prisma = new PrismaClient();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Get budget summary
app.get('/budget/summary', async (req, res) => {
  try {
    const currentDate = new Date();
    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
    const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
    
    // For now, return a simple mock budget summary
    // In a real app, you'd have budget tables and calculations
    const totalBudgeted = 300000; // $3000 in cents
    
    const actualSpending = await prisma.transaction.aggregate({
      where: {
        date: { gte: startOfMonth, lte: endOfMonth },
        amountCents: { lt: 0 } // Only expenses
      },
      _sum: { amountCents: true }
    });
    
    const totalSpent = Math.abs(actualSpending._sum.amountCents || 0);
    const remaining = totalBudgeted - totalSpent;
    
    res.json({
      totalBudgeted,
      totalSpent,
      remaining,
      formattedTotalBudgeted: (totalBudgeted / 100).toFixed(2),
      formattedTotalSpent: (totalSpent / 100).toFixed(2),
      formattedRemaining: (remaining / 100).toFixed(2)
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get budget summary' });
  }
});

module.exports.handler = serverless(app);
