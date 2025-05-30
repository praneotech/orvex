import { Router, Request, Response } from 'express';
import { createUser, addDomains, getDomains, getApiKey } from '../controllers/userController';
import { localOnly } from '../middleware/localOnly';

const router = Router();

// Apply localOnly middleware to all routes
router.use(localOnly);

// Create a new user
router.post('/create', createUser);

// Add domains to an existing user
router.post('/:userId/domains', addDomains);

// Get domains for a user
router.get('/:userId/domains', getDomains);

// Get API key for a user (by userId or name)
router.get('/apikey', getApiKey);

export default router; 