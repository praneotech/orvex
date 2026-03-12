import { Router, Request, Response } from 'express';

import { superAdminAuth, SuperAdminRequest } from '../middleware/superAdminAuth';
import { SuperAdminService } from '../services/superAdminService';
import { UserService } from '../services/userService';

const router = Router();

/**
 * @swagger
 * /api/superadmin/login:
 *   post:
 *     summary: SuperAdmin Login
 *     description: Authenticate SuperAdmin and get JWT token
 *     tags: [SuperAdmin]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/SuperAdminLogin'
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 token:
 *                   type: string
 *                   description: JWT token for authentication
 *                 message:
 *                   type: string
 *                   example: Login successful
 *       401:
 *         description: Invalid credentials
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const result = await SuperAdminService.login(email, password);

    if (!result.success) {
      return res.status(401).json({ error: result.error });
    }

    res.json({
      success: true,
      token: result.token,
      message: 'Login successful'
    });
  } catch (error) {
    console.error('SuperAdmin login route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/users:
 *   post:
 *     summary: Create User
 *     description: Create a new user with API key and recovery key. Both keys are only shown once during creation and must be stored securely. (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateUser'
 *     responses:
 *       200:
 *         description: User created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 user:
 *                   $ref: '#/components/schemas/CreateUserResponse'
 *                 message:
 *                   type: string
 *                   example: User created successfully
 *       400:
 *         description: Bad request (missing required fields, invalid domains)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Conflict (username already exists, domains already exist)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/users', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const { userName, domains } = req.body;

    if (!userName) {
      return res.status(400).json({ error: 'User name is required' });
    }

    if (!Array.isArray(domains)) {
      return res.status(400).json({ error: 'Domains must be an array of strings' });
    }

    const result = await UserService.createUser(userName, domains);

    if (!result.success) {
      // Check if it's a conflict error (username or domain already exists)
      if (result.error?.includes('already exists')) {
        return res.status(409).json({ error: result.error });
      }
      return res.status(400).json({ error: result.error });
    }

    res.json({
      success: true,
      user: {
        id: result.user.id,
        name: result.user.name,
        apiKey: result.user.apiKey, // Only time API key is exposed
        recoveryKey: result.user.recoveryKey, // Only time recovery key is exposed
        domains: result.user.domains,
        createdAt: result.user.createdAt
      },
      message: 'User created successfully. Store both API key and recovery key securely!'
    });
  } catch (error) {
    console.error('Create user route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/users:
 *   get:
 *     summary: Get All Users
 *     description: Get paginated list of users with search functionality (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 10
 *         description: Number of users per page (max 100)
 *       - in: query
 *         name: search
 *         schema:
 *           type: string
 *         description: Search term for user name or domain, if you provide none, you get all users
 *     responses:
 *       200:
 *         description: List of users retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 users:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/User'
 *                 pagination:
 *                   $ref: '#/components/schemas/Pagination'
 *       400:
 *         description: Bad request (invalid pagination parameters)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/users', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    // Parse pagination parameters
    const page = parseInt(req.query.page as string) || 1;
    const limit = Math.min(parseInt(req.query.limit as string) || 10, 100); // Max 100 per page
    const search = req.query.search as string || '';

    // Validate parameters
    if (page < 1 || limit < 1) {
      return res.status(400).json({ error: 'Invalid pagination parameters' });
    }

    const result = await UserService.getUsers({ page, limit, search });

    // Don't expose API keys or hashes
    const safeUsers = result.users.map((user: any) => ({
      id: user.id,
      name: user.name,
      domains: user.domains,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      _count: user._count
    }));

    res.json({
      success: true,
      users: safeUsers,
      pagination: result.pagination
    });
  } catch (error) {
    console.error('Get users route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/logout:
 *   post:
 *     summary: SuperAdmin Logout
 *     description: Logout and invalidate current session (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Logout successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Success'
 *       400:
 *         description: Bad request
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/logout', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.substring(7); // Remove 'Bearer ' prefix

    if (!token) {
      return res.status(400).json({ error: 'No token provided' });
    }

    const success = await SuperAdminService.logout(token);

    if (success) {
      res.json({ success: true, message: 'Logged out successfully' });
    } else {
      res.status(400).json({ error: 'Logout failed' });
    }
  } catch (error) {
    console.error('Logout route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/sessions:
 *   get:
 *     summary: Get Active Sessions
 *     description: Get list of all active SuperAdmin sessions (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Active sessions retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 sessions:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                         format: uuid
 *                       createdAt:
 *                         type: string
 *                         format: date-time
 *                       expiresAt:
 *                         type: string
 *                         format: date-time
 *                       isActive:
 *                         type: boolean
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/sessions', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const sessions = await SuperAdminService.getActiveSessions();

    res.json({
      success: true,
      sessions: sessions.map(session => ({
        id: session.id,
        createdAt: session.createdAt,
        expiresAt: session.expiresAt,
        isActive: session.expiresAt > new Date()
      }))
    });
  } catch (error) {
    console.error('Get sessions route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/logout-all:
 *   post:
 *     summary: Force Logout All Devices
 *     description: Logout from all devices and invalidate all sessions (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: All devices logged out successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: Logged out from 3 devices
 *                 count:
 *                   type: integer
 *                   description: Number of sessions invalidated
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/logout-all', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const count = await SuperAdminService.logoutAllDevices();

    res.json({
      success: true,
      message: `Logged out from ${count} devices`,
      count
    });
  } catch (error) {
    console.error('Logout all route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/recover-key:
 *   post:
 *     summary: Recover User API Key
 *     description: Recover user API key using recovery key. Both API key and recovery key will be regenerated for enhanced security. All encrypted files will be re-encrypted with the new API key to maintain accessibility. (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RecoverApiKey'
 *     responses:
 *       200:
 *         description: API key and recovery key regenerated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 apiKey:
 *                   type: string
 *                   description: New API key for the user
 *                 recoveryKey:
 *                   type: string
 *                   description: New recovery key for the user (store securely)
 *                 message:
 *                   type: string
 *                   example: API key and recovery key regenerated successfully. Store both keys securely!
 *       400:
 *         description: Bad request or invalid recovery key
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/recover-key', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const { userId, recoveryKey } = req.body;

    if (!userId || !recoveryKey) {
      return res.status(400).json({ error: 'User ID and recovery key are required' });
    }

    const result = await UserService.recoverApiKey(userId, recoveryKey);

    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    res.json({
      success: true,
      apiKey: result.apiKey,
      recoveryKey: result.recoveryKey,
      message: 'API key and recovery key regenerated successfully. Store both keys securely!'
    });
  } catch (error) {
    console.error('Recover key route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/users/{userId}:
 *   get:
 *     summary: Get User by ID
 *     description: Get detailed user information by user ID (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: User ID to retrieve
 *     responses:
 *       200:
 *         description: User retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Bad request (invalid user ID)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/users/:userId', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    const user = await UserService.getUserById(userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Don't expose sensitive information
    const safeUser = {
      id: user.id,
      name: user.name,
      domains: user.domains || [],
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      _count: user._count
    };

    res.json({
      success: true,
      user: safeUser
    });
  } catch (error) {
    console.error('Get user by ID route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/users/{userId}/domains:
 *   post:
 *     summary: Add Domain to User
 *     description: Add a new domain to an existing user (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: User ID to add domain to
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: ['domains']
 *             properties:
 *               domains:
 *                 type: array
 *                 items:
 *                   type: string
 *                 example: ['newdomain.com', 'another.com']
 *                 description: Array of domain strings to add
 *     responses:
 *       200:
 *         description: Domain added successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 domains:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Domain'
 *                 message:
 *                   type: string
 *                   example: Domain added successfully
 *       400:
 *         description: Bad request (invalid domain or user ID)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       409:
 *         description: Domain already exists
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.post('/users/:userId/domains', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  try {
    const { userId } = req.params;
    const { domains } = req.body;

    if (!userId) {
      return res.status(400).json({ error: 'User ID is required' });
    }

    if (!Array.isArray(domains)) {
      return res.status(400).json({ error: 'Domains must be an array of strings' });
    }

    const result = await UserService.addDomainToUser(userId, domains);

    if (!result.success) {
      if (result.error?.includes('not found')) {
        return res.status(404).json({ error: result.error });
      }
      if (result.error?.includes('already exists')) {
        return res.status(409).json({ error: result.error });
      }
      return res.status(400).json({ error: result.error });
    }

    res.json({
      success: true,
      domains: result.domain,
      message: 'Domains added successfully'
    });
  } catch (error) {
    console.error('Add domain route error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * @swagger
 * /api/superadmin/health:
 *   get:
 *     summary: Health Check
 *     description: Check if SuperAdmin authentication is working (SuperAdmin only)
 *     tags: [SuperAdmin]
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Authentication successful
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 message:
 *                   type: string
 *                   example: SuperAdmin authenticated successfully
 *                 timestamp:
 *                   type: string
 *                   format: date-time
 *       401:
 *         description: Unauthorized
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
router.get('/health', superAdminAuth, async (req: SuperAdminRequest, res: Response) => {
  res.json({
    success: true,
    message: 'SuperAdmin authenticated successfully',
    timestamp: new Date().toISOString()
  });
});

export default router; 