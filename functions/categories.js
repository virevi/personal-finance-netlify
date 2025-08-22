require('dotenv').config();
const serverless = require('serverless-http');
const express = require('express');
const { PrismaClient } = require('@prisma/client');
const cors = require('cors');

const prisma = new PrismaClient();
const app = express();

app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// Get all categories
app.get('/categories', async (req, res) => {
  try {
    const categories = await prisma.category.findMany({
      include: {
        parent: { select: { name: true } },
        children: { select: { id: true, name: true } }
      },
      orderBy: { name: 'asc' }
    });
    
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch categories' });
  }
});

// Create new category
app.post('/categories', async (req, res) => {
  try {
    const { name, parentId, isIncome = false } = req.body;
    
    if (!name) {
      return res.status(400).json({ error: 'Category name is required' });
    }
    
    const category = await prisma.category.create({
      data: { name, parentId, isIncome },
      include: {
        parent: { select: { name: true } }
      }
    });
    
    res.status(201).json(category);
  } catch (error) {
    res.status(500).json({ error: 'Failed to create category' });
  }
});

// Update category
app.put('/categories/:id', async (req, res) => {
  try {
    const { name, parentId, isIncome } = req.body;
    
    const category = await prisma.category.update({
      where: { id: req.params.id },
      data: { name, parentId, isIncome },
      include: {
        parent: { select: { name: true } }
      }
    });
    
    res.json(category);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update category' });
  }
});

// Delete category
app.delete('/categories/:id', async (req, res) => {
  try {
    const transactionCount = await prisma.transaction.count({
      where: { categoryId: req.params.id }
    });
    
    if (transactionCount > 0) {
      return res.status(400).json({ 
        error: 'Cannot delete category with existing transactions' 
      });
    }
    
    await prisma.category.delete({
      where: { id: req.params.id }
    });
    
    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

module.exports.handler = serverless(app);
