import { Request, Response, NextFunction } from 'express';

import { SuperAdminService } from '../services/superAdminService';

export interface SuperAdminRequest extends Request {
  isSuperAdmin?: boolean;
}

export const superAdminAuth = async (
  req: SuperAdminRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix
    
    const isValid = await SuperAdminService.verifyToken(token);
    
    if (!isValid) {
      return res.status(401).json({ error: 'Invalid or expired token' });
    }

    req.isSuperAdmin = true;
    next();
  } catch (error) {
    console.error('SuperAdmin auth error:', error);
    return res.status(401).json({ error: 'Authentication failed' });
  }
}; 