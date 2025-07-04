import { Request, Response } from 'express';
import { FileType, Domain, StorageProvider } from '@prisma/client';
import prisma from '../db';
import storageService from '../services/storageService';
import { v4 as uuidv4 } from 'uuid';

// POST /api/files/upload
export const uploadFile = async (req: any, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    const { originalname, mimetype, buffer, size } = req.file;
    const origin = req.get('origin') || req.get('host');
    
    if (!origin) {
      res.status(400).json({ error: 'Origin is required' });
      return;
    }

    // Extract domain from origin
    const domain = origin.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/+$/, '');

    // Validate file size (10MB limit)
    if (size > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'File size exceeds 10MB limit' });
      return;
    }

    // Validate file name
    if (!originalname || originalname.length > 255) {
      res.status(400).json({ error: 'Invalid file name' });
      return;
    }

    // Validate that the domain belongs to the user
    const userDomain = req.user.domains.find((d: Domain) => d.value.toLowerCase() === domain.toLowerCase());
    if (!userDomain) {
      res.status(403).json({ error: 'Domain not authorized for this user' });
      return;
    }

    // Determine file type
    let fileType: FileType;
    if (mimetype.startsWith('image/')) {
      fileType = FileType.IMAGE;
    } else if (mimetype.startsWith('video/')) {
      fileType = FileType.VIDEO;
    } else if (mimetype.startsWith('audio/')) {
      fileType = FileType.AUDIO;
    } else if (mimetype.startsWith('application/pdf') || 
               mimetype.includes('document') || 
               mimetype.includes('text')) {
      fileType = FileType.DOCUMENT;
    } else {
      fileType = FileType.OTHER;
    }

    // Generate unique file name
    const fileId = uuidv4();
    const fileExtension = originalname.split('.').pop()?.toLowerCase() || '';
    const dropboxFileName = `${fileId}.${fileExtension}`;

    // Determine storage provider (can be made configurable via request or user preference)
    const storageProvider = (req.body.storageProvider as StorageProvider) || StorageProvider.DROPBOX;
    
    if (!storageService.isProviderSupported(storageProvider)) {
      res.status(400).json({
        error: 'Unsupported storage provider',
        supportedProviders: storageService.getSupportedProviders()
      });
      return;
    }

    // Upload to storage provider
    const storagePath = `/${req.user.id}/${userDomain.id}/${dropboxFileName}`;
    const uploadResponse = await storageService.uploadFile(storageProvider, storagePath, buffer, mimetype);

    if (!uploadResponse.success) {
      res.status(500).json({
        error: 'Failed to upload file to storage',
        details: uploadResponse.error
      });
      return;
    }

    // Create file record in database
    if (uploadResponse.path) {
      const file = await prisma.file.create({
        data: {
          id: fileId,
          domainId: userDomain.id,
          type: fileType,
          storageProvider: storageProvider,
          storageId: uploadResponse.path,
          fileName: originalname,
          mimeType: mimetype,
          isPublic: false, // Default to private
          metadata: {
            originalName: originalname,
            size: size,
            uploadedAt: new Date().toISOString(),
            extension: fileExtension,
            dimensions: fileType === FileType.IMAGE ? await getImageDimensions(buffer) : undefined
          }
        }
      });

      res.status(201).json({
        message: 'File uploaded successfully',
        file: {
          id: file.id,
          fileName: file.fileName,
          type: file.type,
          mimeType: file.mimeType,
          uploadedAt: file.uploadedAt,
          isPublic: file.isPublic,
          size: size,
          metadata: file.metadata
        },
        storageProvider: storageProvider,
        storagePath: storagePath
      });
    }

  } catch (error) {
    console.error('Error uploading file:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

// Helper function to get image dimensions
async function getImageDimensions(buffer: Buffer): Promise<{ width: number; height: number } | undefined> {
  try {
    const sharp = require('sharp');
    const metadata = await sharp(buffer).metadata();
    return {
      width: metadata.width || 0,
      height: metadata.height || 0
    };
  } catch (error) {
    console.error('Error getting image dimensions:', error);
    return undefined;
  }
}

// DELETE /api/files/:fileId
export const deleteFile = async (req: any, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    const { fileId } = req.params;

    if (!fileId) {
      res.status(400).json({ error: 'File ID is required' });
      return;
    }

    // Find the file in database
    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: {
        domain: true
      }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    const origin = req.get('origin') || req.get('host');
    
    if (!origin) {
      res.status(400).json({ error: 'Origin is required' });
      return;
    }
    // Extract domain from origin
    const domain = origin.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/+$/, '');

    const userDomain = req.user.domains.find((d: Domain) => d.value.toLowerCase() === domain.toLowerCase());
    if (!userDomain) {
      res.status(403).json({ error: 'Domain not authorized for this user' });
      return;
    }

    // Delete from storage provider
    const deleteResponse = await storageService.deleteFile(file.storageProvider, file.storageId);
    if (!deleteResponse.success) {
      res.status(500).json({
        error: 'Failed to delete file from storage',
        details: deleteResponse.error
      });
      return;
    }

    // Delete from database
    await prisma.file.delete({
      where: { id: fileId }
    });

    res.status(200).json({
      message: 'File deleted successfully',
      file: {
        id: file.id,
        fileName: file.fileName,
        type: file.type,
        mimeType: file.mimeType,
        uploadedAt: file.uploadedAt,
        isPublic: file.isPublic,
        metadata: file.metadata
      }
    });

  } catch (error) {
    console.error('Error deleting file:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

// GET /api/files/domain/:domainId
export const listFiles = async (req: any, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    const origin = req.get('origin') || req.get('host');
    
    if (!origin) {
      res.status(400).json({ error: 'Origin is required' });
      return;
    }
    // Extract domain from origin
    const domain = origin.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/+$/, '');

    const userDomain = req.user.domains.find((d: Domain) => d.value.toLowerCase() === domain.toLowerCase());
    if (!userDomain) {
      res.status(403).json({ error: 'Domain not authorized for this user' });
      return;
    }

    const domainId = userDomain.id;

    if (!domainId) {
      res.status(400).json({ error: 'Domain ID is required' });
      return;
    }

    // Get all files for the domain with pagination
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    const [files, total] = await Promise.all([
      prisma.file.findMany({
        where: { domainId },
        orderBy: { uploadedAt: 'desc' },
        skip,
        take: limit,
        select: {
          id: true,
          fileName: true,
          type: true,
          mimeType: true,
          uploadedAt: true,
          isPublic: true,
          metadata: true,
          storageProvider: true,
          storageId: true
        }
      }),
      prisma.file.count({
        where: { domainId }
      })
    ]);

    res.status(200).json({
      files,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });

  } catch (error) {
    console.error('Error listing files:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

// GET /api/files/:fileId/url
export const getFileUrl = async (req: any, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    const { fileId } = req.params;

    const origin = req.get('origin') || req.get('host');
    
    if (!origin) {
      res.status(400).json({ error: 'Origin is required' });
      return;
    }

    if (!fileId) {
      res.status(400).json({ error: 'File ID is required' });
      return;
    }

    // Find the file in database
    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: {
        domain: true
      }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Extract domain from origin
    const domain = origin.replace(/^(https?:\/\/)?(www\.)?/, '').replace(/\/+$/, '');

    // Verify that the file belongs to one of the user's domains
    const userDomain = req.user.domains.find((d: Domain) => 
      d.id === file.domainId && d.value.toLowerCase() === domain.toLowerCase()
    );

    if (!userDomain) {
      res.status(403).json({ error: 'You do not have permission to access this file' });
      return;
    }

    // Get temporary URL from storage provider
    const urlResponse = await storageService.getUrl(file.storageProvider, file.storageId);
    if (!urlResponse.success) {
      res.status(500).json({
        error: 'Failed to get file URL',
        details: urlResponse.error
      });
      return;
    }

    res.status(200).json({
      url: urlResponse.link,
      expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000), // 4 hours from now
      file: {
        id: file.id,
        fileName: file.fileName,
        type: file.type,
        mimeType: file.mimeType,
        uploadedAt: file.uploadedAt,
        isPublic: file.isPublic,
        metadata: file.metadata
      }
    });

  } catch (error) {
    console.error('Error getting file URL:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
}; 