import { Request, Response } from 'express';
import { FileType, StorageProvider } from '@prisma/client';
import prisma from '../db';
import storageService from '../services/storageService';
import { UserService } from '../services/userService';
import { EncryptionService } from '../utils/encryption';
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

    // Get API key from headers
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      res.status(401).json({ error: 'API key is required' });
      return;
    }

    // Get user from API key
    const user = await UserService.verifyApiKey(apiKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }
    console.log('User:', user);

    const { originalname, mimetype, buffer, size } = req.file;

    // Use folder param from query or body, or default
    const folderName = (req.query.folder as string) || (req.body.folder as string) || 'default';

    // Get all user domains
    const userDomains = await prisma.domain.findMany({
      where: { userId: user.id }
    });

    if (userDomains.length === 0) {
      res.status(400).json({ error: 'User has no authorized domains' });
      return;
    }

    // Determine which domain to use
    let userDomain;
    if (userDomains.length === 1) {
      // If user has only one domain, use it automatically
      userDomain = userDomains[0];
    } else {
      // If user has multiple domains, require domainId in request
      const domainId = req.body.domainId || req.query.domainId;
      if (!domainId) {
        res.status(400).json({ 
          error: 'Domain ID is required when user has multiple domains',
          availableDomains: userDomains.map(d => ({ id: d.id, value: d.value }))
        });
        return;
      }
      
      userDomain = userDomains.find(d => d.id === domainId);
      if (!userDomain) {
        res.status(400).json({ 
          error: 'Invalid domain ID',
          availableDomains: userDomains.map(d => ({ id: d.id, value: d.value }))
        });
        return;
      }
    }

    // Ensure folder exists or create it
    let folderRecord = await prisma.folder.findUnique({
      where: {
        name_domainId: {
          name: folderName,
          domainId: userDomain.id
        }
      }
    });

    if (!folderRecord) {
      folderRecord = await prisma.folder.create({
        data: {
          name: folderName,
          domainId: userDomain.id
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
    const storageFileName = `${fileId}.${fileExtension}`;

    // Check if file should be protected (encrypted)
    const isProtected = req.body.isProtected === 'true' || req.body.isProtected === true;
    
    // Prepare file buffer and encryption metadata
    let fileBuffer = buffer;
    let encryptionKey: string | null = null;
    let iv: string | null = null;
    let encryptionTag: string | null = null;
    
    if (isProtected) {
      // Generate encryption key for this file
      encryptionKey = EncryptionService.generateKey();
      
      // Encrypt the file
      const encryptionResult = EncryptionService.encryptFile(buffer, encryptionKey);
      fileBuffer = encryptionResult.encryptedData;
      iv = encryptionResult.iv;
      encryptionTag = encryptionResult.tag;
      
      // Encrypt the file key with user's master key
      const userMasterKey = EncryptionService.deriveUserMasterKey(apiKey);
      const encryptedFileKey = EncryptionService.encryptFileKey(encryptionKey, userMasterKey);
      encryptionKey = encryptedFileKey.encryptedKey;
      
      console.log('File encrypted successfully');
    }

    // Determine storage provider
    const storageProvider = (req.body.storageProvider as StorageProvider) || StorageProvider.CLOUDFLARE_R2;

    if (!(await storageService.isProviderAvailable(storageProvider))) {
      res.status(400).json({
        error: 'Storage provider not available',
        availableProviders: await storageService.getAvailableProviders()
      });
      return;
    }

    // Upload to storage provider
    const storagePath = `/${user.id}/${userDomain.id}/${folderName}/${storageFileName}`;

    console.log('REQ.FILE DEBUG:', {
      exists: !!req.file,
      originalname: req.file?.originalname,
      mimetype: req.file?.mimetype,
      bufferLength: req.file?.buffer?.length,
      isProtected,
      encrypted: isProtected ? 'Yes' : 'No'
    });

    const uploadResponse = await storageService.uploadFile(storageProvider, storagePath, fileBuffer, mimetype);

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
          fileSize: size,
          isProtected: isProtected,
          encryptionKey: encryptionKey,
          iv: iv,
          metadata: {
            originalName: originalname,
            uploadedAt: new Date().toISOString(),
            extension: fileExtension,
            dimensions: fileType === FileType.IMAGE ? await getImageDimensions(buffer) : undefined,
            encrypted: isProtected,
            ...(isProtected && encryptionTag ? { tag: encryptionTag } : {})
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
          isProtected: file.isProtected,
          fileSize: file.fileSize,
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
    // Get API key from headers
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      res.status(401).json({ error: 'API key is required' });
      return;
    }

    // Get user from API key
    const user = await UserService.verifyApiKey(apiKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    const { fileId } = req.params;

    if (!fileId) {
      res.status(400).json({ error: 'File ID is required' });
      return;
    }

    // Find the file in database, including its folder and domain
    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: {
        folder: {
          include: {
            domain: true
          }
        }
      }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Make sure the file belongs to the authenticated user via the domain
    if (!file.folder?.domain || file.folder.domain.userId !== user.id) {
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
        isProtected: file.isProtected,
        fileSize: file.fileSize,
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
    // Get API key from headers
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      res.status(401).json({ error: 'API key is required' });
      return;
    }

    // Get user from API key
    const user = await UserService.verifyApiKey(apiKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    const folderName = (req.query.folder as string) || (req.body.folder as string) || 'default';

    // Get all user domains
    const userDomains = await prisma.domain.findMany({
      where: { userId: user.id }
    });

    if (userDomains.length === 0) {
      res.status(400).json({ error: 'User has no authorized domains' });
      return;
    }

    // Determine which domain to use
    let userDomain;
    if (userDomains.length === 1) {
      // If user has only one domain, use it automatically
      userDomain = userDomains[0];
    } else {
      // If user has multiple domains, require domainId in request
      const domainId = req.query.domainId;
      if (!domainId) {
        res.status(400).json({ 
          error: 'Domain ID is required when user has multiple domains',
          availableDomains: userDomains.map(d => ({ id: d.id, value: d.value }))
        });
        return;
      }
      
      userDomain = userDomains.find(d => d.id === domainId);
      if (!userDomain) {
        res.status(400).json({ 
          error: 'Invalid domain ID',
          availableDomains: userDomains.map(d => ({ id: d.id, value: d.value }))
        });
        return;
      }
    }

    // Get the folder by name and domainId
    const folder = await prisma.folder.findUnique({
      where: {
        name_domainId: {
          name: folderName,
          domainId: userDomain.id
        }
      }
    });

    if (!folder) {
      res.status(404).json({ error: 'Folder not found' });
      return;
    }

    // Pagination parameters
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    // Validate pagination parameters
    if (page < 1 || limit < 1 || limit > 100) {
      res.status(400).json({ 
        error: 'Invalid pagination parameters. Page must be >= 1, limit must be between 1 and 100' 
      });
      return;
    }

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
          isProtected: true,
          fileSize: true,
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
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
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
    const { fileId } = req.params;

    if (!fileId) {
      res.status(400).json({ error: 'File ID is required' });
      return;
    }

    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: { 
        folder: {
          include: {
            domain: true
          }
        }
      }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Check if file is protected
    if (file.isProtected) {
      // API key is required for protected files
      const apiKey = req.headers['x-api-key'];
      if (!apiKey) {
        res.status(401).json({ error: 'API key is required for protected files' });
        return;
      }

      // Get user from API key
      const user = await UserService.verifyApiKey(apiKey);
      if (!user) {
        res.status(401).json({ error: 'Invalid API key' });
        return;
      }

      // Verify user has access to this file
      if (!file.folder?.domain || file.folder.domain.userId !== user.id) {
        res.status(403).json({ error: 'You do not have permission to access this file' });
        return;
      }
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
      expiresAt: new Date(Date.now() + 4 * 60 * 60 * 1000), // 4 hours
      file: {
        id: file.id,
        fileName: file.fileName,
        type: file.type,
        mimeType: file.mimeType,
        uploadedAt: file.uploadedAt,
        isProtected: file.isProtected,
        fileSize: file.fileSize,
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

export const updateFile = async (req: any, res: Response): Promise<void> => {
  console.log(' [updateFile] Request received');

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

    // Get API key from headers
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      res.status(401).json({ error: 'API key is required' });
      return;
    }

    // Get user from API key
    const user = await UserService.verifyApiKey(apiKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    const { fileId } = req.params;
    if (!fileId) {
      res.status(400).json({ error: 'File ID is required' });
      return;
    }

    const { originalname, mimetype, buffer, size } = req.file;

    // Find the existing file
    const existingFile = await prisma.file.findUnique({
      where: { id: fileId },
      include: {
        folder: {
          include: {
            domain: true
          }
        }
      }
    });

    if (!existingFile) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Make sure the file belongs to the authenticated user
    if (!existingFile.folder?.domain || existingFile.folder.domain.userId !== user.id) {
      res.status(403).json({ error: 'You do not have permission to update this file' });
      return;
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

    const fileExtension = originalname.split('.').pop()?.toLowerCase() || '';
    const storageFileName = `${fileId}.${fileExtension}`;

    // Check if file should be protected (encrypted)
    const isProtected = req.body.isProtected === 'true' || req.body.isProtected === true;
    
    // Prepare file buffer and encryption metadata
    let fileBuffer = buffer;
    let encryptionKey: string | null = null;
    let iv: string | null = null;
    let encryptionTag: string | null = null;
    
    if (isProtected) {
      // Generate encryption key for this file
      encryptionKey = EncryptionService.generateKey();
      
      // Encrypt the file
      const encryptionResult = EncryptionService.encryptFile(buffer, encryptionKey);
      fileBuffer = encryptionResult.encryptedData;
      iv = encryptionResult.iv;
      encryptionTag = encryptionResult.tag;
      
      // Encrypt the file key with user's master key
      const userMasterKey = EncryptionService.deriveUserMasterKey(apiKey);
      const encryptedFileKey = EncryptionService.encryptFileKey(encryptionKey, userMasterKey);
      encryptionKey = encryptedFileKey.encryptedKey;
      
      console.log('File encrypted successfully');
    }

    // Delete old file from storage
    const deleteResponse = await storageService.deleteFile(existingFile.storageProvider, existingFile.storageId);
    if (!deleteResponse.success) {
      console.warn('Failed to delete old file from storage:', deleteResponse.error);
      // Continue anyway as we'll upload the new version
    }

    // Upload new file to storage
    const storagePath = `/${user.id}/${existingFile.folder.domain.id}/${existingFile.folder.name}/${storageFileName}`;
    
    console.log('REQ.FILE DEBUG:', {
      exists: !!req.file,
      originalname: req.file?.originalname,
      mimetype: req.file?.mimetype,
      bufferLength: req.file?.buffer?.length,
      isProtected,
      encrypted: isProtected ? 'Yes' : 'No'
    });

    const uploadResponse = await storageService.uploadFile(existingFile.storageProvider, storagePath, fileBuffer, mimetype);

    if (!uploadResponse.success) {
      res.status(500).json({
        error: 'Failed to upload new file to storage',
        details: uploadResponse.error
      });
      return;
    }

    // Update file record in database
    if (uploadResponse.path) {
      const updatedFile = await prisma.file.update({
        where: { id: fileId },
        data: {
          type: fileType,
          storageId: uploadResponse.path,
          fileName: originalname,
          mimeType: mimetype,
          fileSize: size,
          isProtected: isProtected,
          encryptionKey: encryptionKey,
          iv: iv,
          metadata: {
            originalName: originalname,
            updatedAt: new Date().toISOString(),
            extension: fileExtension,
            dimensions: fileType === FileType.IMAGE ? await getImageDimensions(buffer) : undefined,
            encrypted: isProtected,
            ...(isProtected && encryptionTag ? { tag: encryptionTag } : {})
          }
        },
        include: {
          folder: {
            select: { name: true }
          }
        }
      });

      res.status(200).json({
        message: 'File updated successfully',
        file: {
          id: updatedFile.id,
          fileName: updatedFile.fileName,
          type: updatedFile.type,
          mimeType: updatedFile.mimeType,
          uploadedAt: updatedFile.uploadedAt,
          isProtected: updatedFile.isProtected,
          fileSize: updatedFile.fileSize,
          folderName: updatedFile.folder?.name,
          metadata: updatedFile.metadata
        },
        storageProvider: existingFile.storageProvider,
        storagePath
      });
    }

  } catch (error) {
    console.error('Error updating file:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

export const downloadFile = async (req: any, res: Response): Promise<void> => {
  try {
    // Get API key from headers
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      res.status(401).json({ error: 'API key is required' });
      return;
    }

    // Get user from API key
    const user = await UserService.verifyApiKey(apiKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    const { fileId } = req.params;

    if (!fileId) {
      res.status(400).json({ error: 'File ID is required' });
      return;
    }

    // Find the file in database, including its folder and domain
    const file = await prisma.file.findUnique({
      where: { id: fileId },
      include: {
        folder: {
          include: {
            domain: true
          }
        }
      }
    });

    if (!file) {
      res.status(404).json({ error: 'File not found' });
      return;
    }

    // Make sure the file belongs to the authenticated user via the domain
    if (!file.folder?.domain || file.folder.domain.userId !== user.id) {
      res.status(403).json({ error: 'You do not have permission to access this file' });
      return;
    }

    // Download file from storage provider
    const downloadResponse = await storageService.downloadFile(file.storageProvider, file.storageId);
    if (!downloadResponse.success || !downloadResponse.data) {
      res.status(500).json({
        error: 'Failed to download file from storage',
        details: downloadResponse.error || 'No file data received'
      });
      return;
    }

    let fileBuffer = downloadResponse.data;
    let mimeType = file.mimeType;

    // Decrypt file if it's protected
    if (file.isProtected && file.encryptionKey && file.iv) {
      try {
        // Derive user's master key from API key
        const userMasterKey = EncryptionService.deriveUserMasterKey(apiKey);
        
        // Decrypt the file encryption key
        const decryptedFileKey = EncryptionService.decryptFileKey(file.encryptionKey, userMasterKey);
        
        // Get the tag from metadata
        const metadata = file.metadata as any;
        const tag = metadata?.tag || '';
        
        // Decrypt the file content
        fileBuffer = EncryptionService.decryptFile(
          downloadResponse.data,
          decryptedFileKey,
          file.iv!,
          tag
        );
        
        console.log('File decrypted successfully');
      } catch (decryptError) {
        console.error('Error decrypting file:', decryptError);
        res.status(500).json({
          error: 'Failed to decrypt file',
          message: 'The file could not be decrypted. This might be due to an invalid API key or corrupted encryption data.'
        });
        return;
      }
    }

    // Set response headers
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Content-Length', fileBuffer.length.toString());

    // Send the file
    res.send(fileBuffer);

  } catch (error) {
    console.error('Error downloading file:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error occurred'
    });
  }
};

export const listFolders = async (req: any, res: Response): Promise<void> => {
  try {
    // Get API key from headers
    const apiKey = req.headers['x-api-key'];
    if (!apiKey) {
      res.status(401).json({ error: 'API key is required' });
      return;
    }

    // Get user from API key
    const user = await UserService.verifyApiKey(apiKey);
    if (!user) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    // Get user's domains
    const userDomains = await prisma.domain.findMany({
      where: { userId: user.id }
    });

    if (userDomains.length === 0) {
      res.status(400).json({ error: 'User has no authorized domains' });
      return;
    }

    // Determine which domain to use
    let userDomain;
    if (userDomains.length === 1) {
      // If user has only one domain, use it automatically
      userDomain = userDomains[0];
    } else {
      // If user has multiple domains, require domainId in request
      const domainId = req.query.domainId;
      if (!domainId) {
        res.status(400).json({ 
          error: 'Domain ID is required when user has multiple domains',
          availableDomains: userDomains.map(d => ({ id: d.id, value: d.value }))
        });
        return;
      }
      
      userDomain = userDomains.find(d => d.id === domainId);
      if (!userDomain) {
        res.status(400).json({ 
          error: 'Invalid domain ID',
          availableDomains: userDomains.map(d => ({ id: d.id, value: d.value }))
        });
        return;
      }
    }

    // Pagination parameters
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 20;
    const skip = (page - 1) * limit;

    // Validate pagination parameters
    if (page < 1 || limit < 1 || limit > 100) {
      res.status(400).json({ 
        error: 'Invalid pagination parameters. Page must be >= 1, limit must be between 1 and 100' 
      });
      return;
    }

    const [folders, total] = await Promise.all([
      prisma.folder.findMany({
        where: { 
          domainId: userDomain.id
        },
        select: {
          id: true,
          name: true,
          createdAt: true,
          updatedAt: true,
          domain: {
            select: {
              id: true,
              value: true
            }
          },
          _count: {
            select: {
              files: true
            }
          }
        },
        orderBy: { createdAt: 'asc' },
        skip,
        take: limit
      }),
      prisma.folder.count({
        where: { 
          domainId: userDomain.id
        }
      })
    ]);

    res.status(200).json({ 
      folders,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        hasNext: page < Math.ceil(total / limit),
        hasPrev: page > 1
      }
    });

  } catch (error) {
    console.error('Error listing folders:', error);
    res.status(500).json({
      error: 'Internal server error',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
