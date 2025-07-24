import { Request, Response, NextFunction, RequestHandler } from 'express';
import { UserService } from '../services/userService';

export const validateApiKey: RequestHandler = async (req: any, res: Response, next: NextFunction): Promise<void> => {
  try {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey || typeof apiKey !== 'string') {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'API key is required in X-API-Key header',
      });
      return;
    }

    // Use the proper API key validation from UserService
    const user = await UserService.verifyApiKey(apiKey);

    if (!user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid API key',
      });
      return;
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: 'Error validating credentials',
    });
  }
};