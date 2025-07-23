import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import userRoutes from './routes/userRoutes';
import { errorHandler } from './middleware/errorHandler';
// import fileRoutes from './routes/fileRoutes';
import superAdminRoutes from './routes/superAdminRoutes';
import swaggerUi from 'swagger-ui-express';
import { specs } from './config/swagger';

dotenv.config();

const prisma = new PrismaClient();

const app = express();
const port = process.env.PORT || 3000;

// CORS configuration - Allow all origins
app.use(cors({
  origin: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
  credentials: true,
  maxAge: 86400 // 24 hours
}));

// Middleware
app.use(express.json());

// Swagger Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Storage Server API Documentation',
}));

// API Documentation JSON
app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(specs);
});

// Routes
app.use('/api/user', userRoutes);
// app.use('/api/files', fileRoutes);
app.use('/api/superadmin', superAdminRoutes);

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
