import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

const prisma = new PrismaClient();

export interface SuperAdminLoginResult {
  success: boolean;
  token?: string;
  error?: string;
}

export class SuperAdminService {
  /**
   * Authenticate SuperAdmin using environment variables
   */
  static async login(email: string, password: string): Promise<SuperAdminLoginResult> {
    try {
      const superAdminEmail = process.env.SUPERADMIN_EMAIL;
      const superAdminPass = process.env.SUPERADMIN_PASS;

      if (!superAdminEmail || !superAdminPass) {
        return { success: false, error: 'SuperAdmin not configured' };
      }

      // Simple comparison (will be replaced with LDAP later)
      if (email !== superAdminEmail || password !== superAdminPass) {
        return { success: false, error: 'Invalid credentials' };
      }

      // Generate JWT token
      const token = jwt.sign(
        { 
          email: superAdminEmail,
          role: 'superadmin'
        },
        process.env.JWT_SECRET || 'your-secret-key',
        { expiresIn: '24h' }
      );

      // Store session in database
      await prisma.superAdminSession.create({
        data: {
          email: superAdminEmail,
          accessToken: token,
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // 24 hours
        }
      });

      return { success: true, token };
    } catch (error) {
      console.error('SuperAdmin login error:', error);
      return { success: false, error: 'Authentication failed' };
    }
  }

  /**
   * Verify SuperAdmin JWT token
   */
  static async verifyToken(token: string): Promise<boolean> {
    try {
      // Verify JWT
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your-secret-key') as any;
      
      // Check if it's a superadmin token
      if (decoded.role !== 'superadmin') {
        return false;
      }

      // Verify email matches environment
      if (decoded.email !== process.env.SUPERADMIN_EMAIL) {
        return false;
      }

      // Check if session exists and is valid
      const session = await prisma.superAdminSession.findFirst({
        where: {
          accessToken: token,
          expiresAt: { gt: new Date() }
        }
      });

      if (!session) {
        return false;
      }

      return true;
    } catch (error) {
      return false;
    }
  }

  /**
   * Logout SuperAdmin (invalidate session)
   */
  static async logout(token: string): Promise<boolean> {
    try {
      await prisma.superAdminSession.delete({
        where: { accessToken: token }
      });
      return true;
    } catch (error) {
      console.error('Logout error:', error);
      return false;
    }
  }

  /**
   * Get all active SuperAdmin sessions
   */
  static async getActiveSessions(): Promise<any[]> {
    try {
      return await prisma.superAdminSession.findMany({
        where: {
          expiresAt: { gt: new Date() }
        },
        orderBy: { createdAt: 'desc' }
      });
    } catch (error) {
      console.error('Get sessions error:', error);
      return [];
    }
  }

  /**
   * Force logout from all devices (invalidate all sessions)
   */
  static async logoutAllDevices(): Promise<number> {
    try {
      const result = await prisma.superAdminSession.deleteMany({
        where: {
          email: process.env.SUPERADMIN_EMAIL
        }
      });
      return result.count;
    } catch (error) {
      console.error('Logout all devices error:', error);
      return 0;
    }
  }
} 