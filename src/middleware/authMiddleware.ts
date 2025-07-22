import { Request, Response, NextFunction, RequestHandler } from 'express';
import prisma from '../db'; 

export const validateApiKey: RequestHandler = async (req: any, res: Response, next: NextFunction): Promise<void> => {
  try {
    // Check both Authorization and X-API-Key headers
    const apiKey =
      req.headers['x-api-key'] ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.substring(7)
        : undefined);

    if (!apiKey || typeof apiKey !== 'string') {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'API key is required',
      });
      return;
    }

    // Find user by API key
    const user = await prisma.user.findUnique({
      where: { apiKey },
    });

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



// import { Request, Response, NextFunction, RequestHandler } from 'express';
// import prisma from '../db';

// export const validateApiKeyAndDomain: RequestHandler = async (req: any, res: Response, next: NextFunction): Promise<void> => {
//   try {
//     // Check both Authorization and X-API-Key headers
//     const apiKey = req.headers['x-api-key'] || 
//                   (req.headers.authorization?.startsWith('Bearer ') ? 
//                    req.headers.authorization.substring(7) : undefined);
//     const origin = req.get('origin') || req.get('host');

//     if (!apiKey || typeof apiKey !== 'string') {
//       res.status(401).json({
//         error: 'Unauthorized',
//         message: 'API key is required'
//       });
//       return;
//     }

//     if (!origin) {
//       res.status(401).json({
//         error: 'Unauthorized',
//         message: 'Origin is required'
//       });
//       return;
//     }

//     // Find user by API key
//     const user = await prisma.user.findUnique({
//       where: { apiKey },
//       include: {
//         domains: true
//       }
//     });

//     if (!user) {
//       res.status(401).json({
//         error: 'Unauthorized',
//         message: 'Invalid API key'
//       });
//       return;
//     }

//     // Check if the origin matches any of the user's domains
//     const originDomain = origin.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/+$/, '');
//     const hasValidDomain = user.domains.some(domain => 
//       domain.value.toLowerCase() === originDomain.toLowerCase()
//     );

//     if (!hasValidDomain) {
//       res.status(403).json({
//         error: 'Forbidden',
//         message: 'Domain not authorized for this API key'
//       });
//       return;
//     }

//     // Attach user to request for use in controllers
//     req.user = user;
//     next();
//   } catch (error) {
//     console.error('Auth middleware error:', error);
//     res.status(500).json({
//       error: 'Internal server error',
//       message: 'Error validating credentials'
//     });
//   }
// }; 