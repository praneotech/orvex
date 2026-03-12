import { PrismaClient } from '@prisma/client';

import { validateDomains } from '../utils/domainUtils';
import { EncryptionService } from '../utils/encryption';

const prisma = new PrismaClient();

export interface CreateUserResult {
  success: boolean;
  user?: any & { apiKey: string; recoveryKey: string }; // Return plain keys only once
  error?: string;
}

export interface RecoverApiKeyResult {
  success: boolean;
  apiKey?: string;
  recoveryKey?: string;
  error?: string;
}

export interface AddDomainResult {
  success: boolean;
  domain?: any;
  error?: string;
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  search?: string;
}

export interface PaginatedUsersResult {
  users: any[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export class UserService {
  /**
   * Verify user API key with O(1) lookup
   */
  static async verifyApiKey(apiKey: string): Promise<any | null> {
    try {
      const lookupHash = EncryptionService.generateLookupHash(apiKey);
      
      // O(1) lookup by hash
      const user = await prisma.user.findUnique({
        where: { apiKeyLookupHash: lookupHash },
        include: {
          domains: true,
          _count: {
            select: {
              domains: true
            }
          }
        }
      });
      
      if (!user) return null;
      
      // Verify the actual key
      return EncryptionService.verifyApiKey(apiKey, user.apiKeyHash, user.apiKeySalt) 
        ? user 
        : null;
    } catch (error) {
      console.error('API key verification error:', error);
      return null;
    }
  }

  /**
   * Create a new user with API key and recovery key
   */
  static async createUser(userName: string, domains: string[]): Promise<CreateUserResult> {
    try {
      // Check if username already exists
      const existingUser = await prisma.user.findUnique({
        where: { name: userName }
      });

      if (existingUser) {
        return { success: false, error: 'Username already exists' };
      }

      // Validate domains
      const { validDomains, errors } = validateDomains(domains);
      
      if (errors.length > 0) {
        return { success: false, error: `Domain validation errors: ${errors.join(', ')}` };
      }

      // Check if any domains already exist in the database
      if (validDomains.length > 0) {
        const existingDomains = await prisma.domain.findMany({
          where: {
            value: {
              in: validDomains
            }
          }
        });

        if (existingDomains.length > 0) {
          const existingDomainValues = existingDomains.map((d: any) => d.value);
          return { 
            success: false, 
            error: `Domains already exist: ${existingDomainValues.join(', ')}` 
          };
        }
      }

      // Generate API key and recovery key
      const apiKey = EncryptionService.generateApiKey();
      const recoveryKey = EncryptionService.generateRecoveryKey();
      
      const apiKeySalt = EncryptionService.generateSalt();
      const recoveryKeySalt = EncryptionService.generateSalt();
      
      const apiKeyHash = EncryptionService.hashApiKey(apiKey, apiKeySalt);
      const recoveryKeyHash = EncryptionService.hashRecoveryKey(recoveryKey, recoveryKeySalt);
      const apiKeyLookupHash = EncryptionService.generateLookupHash(apiKey);

      // Prepare domain creation data
      const domainData = validDomains.map(domain => ({ value: domain }));

      // Create user with hashed keys
      const user = await prisma.user.create({
        data: {
          name: userName,
          apiKeyHash,
          apiKeySalt,
          apiKeyLookupHash,
          recoveryKeyHash,
          recoveryKeySalt,
          domains: {
            create: domainData
          }
        },
        include: {
          domains: true
        }
      });

      // Return user with plain keys (only time they're exposed)
      return {
        success: true,
        user: {
          ...user,
          apiKey,
          recoveryKey
        } as any & { apiKey: string; recoveryKey: string }
      };
    } catch (error) {
      console.error('Create user error:', error);
      return { success: false, error: 'Failed to create user' };
    }
  }

  /**
   * Get users with pagination and search
   */
  static async getUsers(params: PaginationParams = {}): Promise<PaginatedUsersResult> {
    const { page = 1, limit = 10, search = '' } = params;
    const skip = (page - 1) * limit;

    // Build where clause for search
    const where = search ? {
      OR: [
        { name: { contains: search, mode: 'insensitive' as const } },
        { domains: { some: { value: { contains: search, mode: 'insensitive' as const } } } }
      ]
    } : {};

    // Get total count
    const total = await prisma.user.count({ where });

    // Get paginated users
    const users = await prisma.user.findMany({
      where,
      include: {
        domains: true,
        _count: {
          select: {
            domains: true
          }
        }
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit
    });

    const totalPages = Math.ceil(total / limit);

    return {
      users,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNext: page < totalPages,
        hasPrev: page > 1
      }
    };
  }

  /**
   * Recover API key using recovery key
   */
  static async recoverApiKey(userId: string, recoveryKey: string): Promise<RecoverApiKeyResult> {
    try {
      // Find user by ID
      const user = await prisma.user.findUnique({
        where: { id: userId }
      });

      if (!user) {
        return { success: false, error: 'User not found' };
      }

      if (!user.recoveryKeyHash || !user.recoveryKeySalt) {
        return { success: false, error: 'Recovery key not configured for this user' };
      }

      // Verify recovery key
      if (!EncryptionService.verifyRecoveryKey(recoveryKey, user.recoveryKeyHash, user.recoveryKeySalt)) {
        return { success: false, error: 'Invalid recovery key' };
      }

      // Generate new API key and recovery key
      const newApiKey = EncryptionService.generateApiKey();
      const newRecoveryKey = EncryptionService.generateRecoveryKey();
      
      const newApiKeySalt = EncryptionService.generateSalt();
      const newRecoveryKeySalt = EncryptionService.generateSalt();
      
      const newApiKeyHash = EncryptionService.hashApiKey(newApiKey, newApiKeySalt);
      const newRecoveryKeyHash = EncryptionService.hashRecoveryKey(newRecoveryKey, newRecoveryKeySalt);
      const newApiKeyLookupHash = EncryptionService.generateLookupHash(newApiKey);

      // Get all protected files for this user that need re-encryption
      const protectedFiles = await prisma.file.findMany({
        where: {
          isProtected: true,
          folder: {
            domain: {
              userId: user.id
            }
          }
        },
        select: {
          id: true,
          encryptionKey: true,
          iv: true
        }
      });

      // Derive master keys
      const oldMasterKey = EncryptionService.deriveUserMasterKeyFromRecovery(recoveryKey);
      const newMasterKey = EncryptionService.deriveUserMasterKey(newApiKey);

      // Re-encrypt all file keys with the new master key
      console.log(`Re-encrypting ${protectedFiles.length} protected files for user ${user.id}`);
      
      const reEncryptionPromises = protectedFiles.map(async (file) => {
        try {
          // Decrypt the file key with the old master key (derived from recovery key)
          const decryptedFileKey = EncryptionService.decryptFileKey(file.encryptionKey!, oldMasterKey);
          
          // Re-encrypt the file key with the new master key
          const reEncryptedFileKey = EncryptionService.encryptFileKey(decryptedFileKey, newMasterKey);
          
          // Update the file with the new encrypted key
          await prisma.file.update({
            where: { id: file.id },
            data: {
              encryptionKey: reEncryptedFileKey.encryptedKey
            }
          });
          
          console.log(`Successfully re-encrypted file key for file ${file.id}`);
        } catch (error) {
          console.error(`Failed to re-encrypt file key for file ${file.id}:`, error);
          throw new Error(`Failed to re-encrypt file keys. Some files may be inaccessible.`);
        }
      });

      // Wait for all re-encryptions to complete
      await Promise.all(reEncryptionPromises);

      // Update user with new API key and recovery key
      await prisma.user.update({
        where: { id: user.id },
        data: {
          apiKeyHash: newApiKeyHash,
          apiKeySalt: newApiKeySalt,
          apiKeyLookupHash: newApiKeyLookupHash,
          recoveryKeyHash: newRecoveryKeyHash,
          recoveryKeySalt: newRecoveryKeySalt
        }
      });

      return { success: true, apiKey: newApiKey, recoveryKey: newRecoveryKey };
    } catch (error) {
      console.error('API key recovery error:', error);
      return { success: false, error: 'Failed to recover API key' };
    }
  }

  /**
   * Get user by ID
   */
  static async getUserById(userId: string): Promise<any | null> {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          domains: true,
          _count: {
            select: {
              domains: true
            }
          }
        }
      });

      return user;
    } catch (error) {
      console.error('Get user by ID error:', error);
      return null;
    }
  }

  /**
   * Add domains to user
   */
  static async addDomainToUser(userId: string, domains: string[]): Promise<AddDomainResult> {
    try {
      // Validate domains
      const { validDomains, errors } = validateDomains(domains);
      
      if (errors.length > 0) {
        return { success: false, error: `Domain validation errors: ${errors.join(', ')}` };
      }

      // Handle empty domains array
      if (validDomains.length === 0) {
        return { success: false, error: 'No valid domains provided' };
      }

      // Check if user exists
      const user = await prisma.user.findUnique({
        where: { id: userId }
      });

      if (!user) {
        return { success: false, error: 'User not found' };
      }

      // Check if any domains already exist in the database
      const existingDomains = await prisma.domain.findMany({
        where: {
          value: {
            in: validDomains
          }
        }
      });

      if (existingDomains.length > 0) {
        const existingDomainValues = existingDomains.map((d: any) => d.value);
        return { 
          success: false, 
          error: `Domains already exist: ${existingDomainValues.join(', ')}` 
        };
      }

      // Add all domains to user
      const createdDomains = await prisma.domain.createMany({
        data: validDomains.map(domain => ({
          value: domain,
          userId: userId
        }))
      });

      // Get the created domains for response
      const createdDomainsList = await prisma.domain.findMany({
        where: {
          userId: userId,
          value: {
            in: validDomains
          }
        }
      });

      return { success: true, domain: createdDomainsList };
    } catch (error) {
      console.error('Add domain to user error:', error);
      return { success: false, error: 'Failed to add domain to user' };
    }
  }
} 