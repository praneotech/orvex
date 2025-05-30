import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import userRoutes from './routes/userRoutes';
import { errorHandler } from './middleware/errorHandler';
import fileRoutes from './routes/fileRoutes';

dotenv.config();

const prisma = new PrismaClient();

const app = express();
const port = process.env.PORT || 3000;

// CORS configuration
app.use(cors({
  origin: async (origin, callback) => {
    // Allow requests with no origin (like mobile apps, curl, etc)
    if (!origin) {
      return callback(null, true);
    }

    try {
      // Extract domain from origin
      const domain = origin.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/+$/, '');
      
      // Check if domain exists in database
      const existingDomain = await prisma.domain.findFirst({
        where: {
          value: {
            equals: domain,
            mode: 'insensitive'
          }
        }
      });

      if (existingDomain) {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    } catch (error) {
      callback(error instanceof Error ? error : new Error('Unknown CORS error'));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  credentials: true,
  maxAge: 86400 // 24 hours
}));

// Middleware
app.use(express.json());

// Routes
app.use('/api/users', userRoutes);
app.use('/api/files', fileRoutes);

// Example public route
app.get('/', (_req, res) => {
  res.send('API is up and running!');
});

// Example secure route (replace with real middleware later)
app.get('/secure', async (req, res) => {
  res.json({ message: 'Secure data placeholder' });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
app.listen(port, () => {
  console.log(`🚀 Server listening at http://localhost:${port}`);
});
