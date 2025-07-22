// src/controllers/userController.ts
import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../db';
import storageService from '../services/storageService';
import { Prisma, StorageProvider } from '@prisma/client';
//import { Prisma } from '@prisma/client';
import { normalizeDomains } from '../utils/domainUtils';

interface CreateUserRequest {
  name: string;
  domains?: string[];
}

interface AddDomainsRequest {
  domains: string[];
}

// POST /api/users/create
export const createUser = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.body) {
      res.status(400).json({ error: 'Request body is required' });
      return;
    }

    const { name, domains } = req.body as CreateUserRequest;

    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      res.status(400).json({ error: 'Valid name is required' });
      return;
    }

    let validDomains: string[] = [];
    if (domains) {
      if (!Array.isArray(domains)) {
        res.status(400).json({ error: 'Domains must be an array' });
        return;
      }

      // Normalize and validate domains
      const { validDomains: normalizedDomains, errors } = normalizeDomains(domains);

      if (errors.length > 0) {
        res.status(400).json({
          error: 'Invalid domains provided',
          invalidDomains: errors
        });
        return;
      }

      validDomains = normalizedDomains;
    }

    const apiKey = uuidv4();

    // Start a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Create user with optional domains
      const user = await tx.user.create({
        data: {
          name: name.trim(),
          apiKey,
          ...(validDomains.length > 0 && {
            domains: {
              create: validDomains.map(value => ({ value }))
            }
          })
        },
        include: {
          domains: true
        }
      });

      try {
        // Create folder in storage providers
        const folderPromises = storageService.getSupportedProviders().map(provider =>
          storageService.createFolder(provider, `/${user.id}`)
        );
        const folderResults = await Promise.allSettled(folderPromises);
        
        const folderInfo = {
          success: true,
          results: folderResults.map((result, index) => ({
            provider: storageService.getSupportedProviders()[index],
            success: result.status === 'fulfilled' && result.value.success,
            path: result.status === 'fulfilled' ? result.value.path : undefined,
            error: result.status === 'rejected' ? result.reason?.message : 
                   (result.status === 'fulfilled' && !result.value.success) ? result.value.error : undefined
          }))
        };
        
        return { user, folderInfo };
      } catch (folderError) {
        console.error('Storage folder creation failed:', folderError);
        throw new Error('Failed to create storage folders');
      }
    });

    res.status(201).json({ 
      message: 'User created successfully', 
      user: {
        id: result.user.id,
        name: result.user.name,
        apiKey: result.user.apiKey,
        domains: result.user.domains
      },
      folderInfo: result.folderInfo 
    });
  } catch (error) {
    console.error('Error creating user:', error);
    
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const target = error.meta?.target as string[] | undefined;
        const field = target?.[0] ?? 'field';
        res.status(409).json({ 
          error: `User with this ${field} already exists`,
          field
        });
        return;
      }
    }
    
    res.status(500).json({ 
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

// POST /api/users/:userId/domains
export const addDomains = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;
    const { domains } = req.body as AddDomainsRequest;

    // Validate userId
    if (!userId || typeof userId !== 'string') {
      res.status(400).json({ error: 'Valid user ID is required' });
      return;
    }

    // Validate domains
    if (!domains || !Array.isArray(domains) || domains.length === 0) {
      res.status(400).json({ error: 'At least one domain is required' });
      return;
    }

    // Normalize and validate domains
    const { validDomains, errors } = normalizeDomains(domains);

    if (errors.length > 0) {
      res.status(400).json({
        error: 'Invalid domains provided',
        invalidDomains: errors
      });
      return;
    }

    if (validDomains.length === 0) {
      res.status(400).json({ error: 'No valid domains provided' });
      return;
    }

    // Start a transaction
    const result = await prisma.$transaction(async (tx) => {
      // Check if user exists
      const user = await tx.user.findUnique({
        where: { id: userId },
        include: { domains: true }
      });

      if (!user) {
        throw new Error('User not found');
      }

      // Get existing domains for duplicate check
      const existingDomains = user.domains.map(d => d.value.toLowerCase());

      // Check for duplicates with existing domains
      const duplicates = validDomains.filter(d => existingDomains.includes(d));
      if (duplicates.length > 0) {
        throw new Error(`Domains already exist: ${duplicates.join(', ')}`);
      }

      // Add new domains
      const addedDomains = await tx.domain.createMany({
        data: validDomains.map(value => ({
          value,
          userId
        }))
      });

      // Fetch updated user with all domains
      const updatedUser = await tx.user.findUnique({
        where: { id: userId },
        include: { domains: true }
      });

      if (!updatedUser) {
        throw new Error('Failed to fetch updated user');
      }

      return { user: updatedUser, addedCount: addedDomains.count };
    });

    if (!result.user) {
      throw new Error('Failed to fetch updated user');
    }

    res.status(200).json({
      message: 'Domains added successfully',
      user: {
        id: result.user.id,
        name: result.user.name,
        domains: result.user.domains
      },
      addedCount: result.addedCount
    });

  } catch (error) {
    console.error('Error adding domains:', error);
    
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        const target = error.meta?.target as string[] | undefined;
        const field = target?.[0] ?? 'field';
        res.status(409).json({ 
          error: `Domain with this ${field} already exists`,
          field
        });
        return;
      }
    }

    if (error instanceof Error) {
      if (error.message === 'User not found') {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      if (error.message.includes('Domains already exist')) {
        res.status(409).json({ error: error.message });
        return;
      }
    }
    
    res.status(500).json({ 
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

// GET /api/users/:userId/domains
export const getDomains = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;

    // Validate userId
    if (!userId || typeof userId !== 'string') {
      res.status(400).json({ error: 'Valid user ID is required' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { domains: true }
    });

    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    res.status(200).json({
      message: 'Domains retrieved successfully',
      domains: user.domains.map(domain => ({
        id: domain.id,
        value: domain.value,
        createdAt: domain.createdAt
      }))
    });

  } catch (error) {
    console.error('Error fetching domains:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

// GET /api/users/apikey?userId=xxx or GET /api/users/apikey?name=xxx
export const getApiKey = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, name } = req.query;

    // Validate that at least one identifier is provided
    if (!userId && !name) {
      res.status(400).json({ 
        error: 'Either userId or name is required',
        example: '/api/users/apikey?userId=xxx or /api/users/apikey?name=xxx'
      });
      return;
    }

    // Validate userId if provided
    if (userId && typeof userId !== 'string') {
      res.status(400).json({ error: 'Invalid userId format' });
      return;
    }

    // Validate name if provided
    if (name && typeof name !== 'string') {
      res.status(400).json({ error: 'Invalid name format' });
      return;
    }

    const user = await prisma.user.findUnique({
      where: {
        ...(userId ? { id: userId } : { name: name as string })
      },
      select: {
        id: true,
        name: true,
        apiKey: true
      }
    });

    if (!user) {
      res.status(404).json({ 
        error: 'User not found',
        details: userId ? `No user found with id: ${userId}` : `No user found with name: ${name}`
      });
      return;
    }

    res.status(200).json({
      message: 'API key retrieved successfully',
      user: {
        id: user.id,
        name: user.name,
        apiKey: user.apiKey
      }
    });

  } catch (error) {
    console.error('Error fetching API key:', error);
    res.status(500).json({ 
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};
