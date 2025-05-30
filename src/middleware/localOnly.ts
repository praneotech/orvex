import { Request, Response, NextFunction, RequestHandler } from 'express';

export const localOnly: RequestHandler = (req: Request, res: Response, next: NextFunction): void => {
  // Get the request origin
  const origin = req.get('origin');
  const ip = req.ip || req.socket.remoteAddress;

  // Check if the request is from localhost
  const isLocalhost = 
    // Check origin
    (!origin || origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) &&
    // Check IP
    (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1');

  if (!isLocalhost) {
    res.status(403).json({
      error: 'Access denied',
      message: 'This endpoint can only be accessed from localhost'
    });
    return;
  }

  next();
}; 