require('dotenv').config();
const serverless = require('serverless-http');
const express = require('express');
const { PrismaClient } = require('@prisma/client');
const cors = require('cors');

const prisma = new PrismaClient();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Get net worth over time
app.get('/reports/net-worth', async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    
    const accounts = await prisma.account.findMany();
    const transactions = await prisma.transaction.findMany({
      where: { date: { gte: startDate } },
      orderBy: { date: 'asc' }
    });
    
    // Calculate net worth progression
    const netWorthData = [];
    let runningBalance = accounts.reduce((sum, acc) => sum + acc.openingBalance, 0);
    
    const dateMap = new Map();
    transactions.forEach(t => {
      const dateKey = t.date.toISOString().split('T')[0];
      if (!dateMap.has(dateKey)) {
        dateMap.set(dateKey, 0);
      }
      dateMap.set(dateKey, dateMap.get(dateKey) + t.amountCents);
    });
    
    for (const [date, amount] of dateMap) {
      runningBalance += amount;
      netWorthData.push({
        date,
        netWorth: runningBalance,
        formattedNetWorth: (runningBalance / 100).toFixed(2)
      });
    }
    
    res.json(netWorthData);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate net worth report' });
  }
});

// Get spending by category
app.get('/reports/category-spending', async (req, res) => {
  try {
    const { days = 30, limit = 10 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    
    const spending = await prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        date: { gte: startDate },
        amountCents: { lt: 0 } // Only expenses (negative amounts)
      },
      _sum: { amountCents: true },
      orderBy: { _sum: { amountCents: 'asc' } },
      take: parseInt(limit)
    });
    
    const categorySpending = await Promise.all(
      spending.map(async (item) => {
        const category = item.categoryId 
          ? await prisma.category.findUnique({ where: { id: item.categoryId } })
          : { name: 'Uncategorized' };
        
        return {
          name: category?.name || 'Uncategorized',
          amount: Math.abs(item._sum.amountCents), // Make positive for display
          formattedAmount: (Math.abs(item._sum.amountCents) / 100).toFixed(2)
        };
      })
    );
    
    res.json(categorySpending);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate category spending report' });
  }
});

// Get cashflow (income vs expenses)
app.get('/reports/cashflow', async (req, res) => {
  try {
    const { months = 6 } = req.query;
    const startDate = new Date();
    startDate.setMonth(startDate.getMonth() - parseInt(months));
    
    const transactions = await prisma.transaction.findMany({
      where: { date: { gte: startDate } },
      orderBy: { date: 'asc' }
    });
    
    const monthlyData = new Map();
    
    transactions.forEach(t => {
      const monthKey = `${t.date.getFullYear()}-${String(t.date.getMonth() + 1).padStart(2, '0')}`;
      
      if (!monthlyData.has(monthKey)) {
        monthlyData.set(monthKey, { income: 0, expenses: 0 });
      }
      
      const data = monthlyData.get(monthKey);
      if (t.amountCents > 0) {
        data.income += t.amountCents;
      } else {
        data.expenses += Math.abs(t.amountCents);
      }
    });
    
    const cashflow = Array.from(monthlyData).map(([month, data]) => ({
      month,
      income: data.income,
      expenses: data.expenses,
      netFlow: data.income - data.expenses,
      formattedIncome: (data.income / 100).toFixed(2),
      formattedExpenses: (data.expenses / 100).toFixed(2),
      formattedNetFlow: ((data.income - data.expenses) / 100).toFixed(2)
    }));
    
    res.json(cashflow);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate cashflow report' });
  }
});

module.exports.handler = serverless(app);
