import { Request, Response } from 'express';
import { FileType, Domain, StorageProvider } from '@prisma/client';
import prisma from '../db';
import storageService from '../services/storageService';
import { v4 as uuidv4 } from 'uuid';

// POST /api/files/upload
export const uploadFile = async (req: any, res: Response): Promise<void> => {
  console.log(' [uploadFile] Request received');

  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }
    console.log(' File Info:', {
      originalname: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype
    });

    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }
    console.log('User:', req.user);

    const { originalname, mimetype, buffer, size } = req.file;

    // Use ?folder param or default
    const folder = (req.query.folder as string) || 'default';

    // Ensure folder exists or create it
    let folderRecord = await prisma.folder.findUnique({
      where: {
        name_userId: {
          name: folder,
          userId: req.user.id
        }
      }
    });

    if (!folderRecord) {
      folderRecord = await prisma.folder.create({
        data: {
          name: folder,
          userId: req.user.id
        }
      });
    }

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

    // Determine storage provider
    const storageProvider = (req.body.storageProvider as StorageProvider) || StorageProvider.DROPBOX;

    if (!storageService.isProviderSupported(storageProvider)) {
      res.status(400).json({
        error: 'Unsupported storage provider',
        supportedProviders: storageService.getSupportedProviders()
      });
      return;
    }

    // Upload to storage provider
    const storagePath = `/${req.user.id}/${folder}/${dropboxFileName}`;

    console.log('REQ.FILE DEBUG:', {
      exists: !!req.file,
      originalname: req.file?.originalname,
      mimetype: req.file?.mimetype,
      bufferLength: req.file?.buffer?.length
    });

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
          folderId: folderRecord.id,
          type: fileType,
          storageProvider,
          storageId: uploadResponse.path,
          fileName: originalname,
          mimeType: mimetype,
          isPublic: false, // Default to private
          metadata: {
            originalName: originalname,
            size,
            uploadedAt: new Date().toISOString(),
            extension: fileExtension,
            dimensions: fileType === FileType.IMAGE ? await getImageDimensions(buffer) : undefined
          }
        },
        include: {
          folder: {
            select: { name: true }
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
          size,
          folderName: file.folder?.name,
          metadata: file.metadata
        },
        storageProvider,
        storagePath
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

    // Find the file in database, including its folder
    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: {
        folder: true
      }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Make sure the file belongs to the authenticated user via the folder
    if (!file.folder || file.folder.userId !== req.user.id) {
      res.status(403).json({ error: 'You do not have permission to delete this file' });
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


 export const listFiles = async (req: any, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    const folderName = (req.query.folder as string) || 'default';

    // Get the folder by name and userId
    const folder = await prisma.folder.findUnique({
      where: {
        name_userId: {
          name: folderName,
          userId: req.user.id
        }
      }
    });

    if (!folder) {
      res.status(404).json({ error: 'Folder not found' });
      return;
    }

    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    const [files, total] = await Promise.all([
      prisma.file.findMany({
        where: { folderId: folder.id },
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
        where: { folderId: folder.id }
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



export const getFileUrl = async (req: any, res: Response): Promise<void> => {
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

    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: { folder: true }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    if (!file.folder || file.folder.userId !== req.user.id) {
      res.status(403).json({ error: 'You do not have permission to access this file' });
      return;
    }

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
      expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000),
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



export const listFolders = async (req: any, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    const folders = await prisma.folder.findMany({
      where: { userId: req.user.id },
      select: {
        id: true,
        name: true,
        createdAt: true,
        updatedAt: true
      },
      orderBy: { createdAt: 'asc' }
    });

    res.status(200).json({ folders });

  } catch (error) {
    console.error('Error listing folders:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
