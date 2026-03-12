import { Readable } from 'stream';

import dotenv from 'dotenv';
import { google } from 'googleapis';

import { BaseStorageProvider, FileMetadata, UploadResponse, FileUrlResponse, DeleteResponse, DownloadResponse, ListFilesResponse } from '../types/storageTypes';

dotenv.config();

interface Config {
  googleClientId: string;
  googleClientSecret: string;
  googleRefreshToken: string;
}

class GoogleDriveService extends BaseStorageProvider {
  private drive: any = null;
  private config!: Config;
  private available: boolean = false;

  constructor() {
    super();
    try {
      const clientId = process.env.GOOGLE_CLIENT_ID;
      const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
      const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

      if (!clientId) {
        throw new Error('GOOGLE_CLIENT_ID is not set in environment variables');
      }
      if (!clientSecret) {
        throw new Error('GOOGLE_CLIENT_SECRET is not set in environment variables');
      }
      if (!refreshToken) {
        throw new Error('GOOGLE_REFRESH_TOKEN is not set in environment variables');
      }

      this.config = {
        googleClientId: clientId,
        googleClientSecret: clientSecret,
        googleRefreshToken: refreshToken
      };

      this.initializeDrive();
      this.available = true;
    } catch (error: any) {
      console.error('Failed to initialize Google Drive service:', error);
      this.available = false;
    }
  }

  public getProviderName(): string {
    return 'Google Drive';
  }

  public isAvailable(): boolean {
    return this.available && this.drive !== null;
  }

  private async initializeDrive() {
    try {
      const oauth2Client = new google.auth.OAuth2(
        this.config.googleClientId,
        this.config.googleClientSecret
      );

      oauth2Client.setCredentials({
        refresh_token: this.config.googleRefreshToken
      });

      this.drive = google.drive({ version: 'v3', auth: oauth2Client });
    } catch (error: any) {
      throw new Error(`Failed to initialize Google Drive client: ${error.message}`);
    }
  }

  public async createFolder(folderPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      if (!this.validatePath(folderPath)) {
        return { success: false, error: 'Invalid folder path' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      // Parse the path to get folder name and parent folder
      const pathParts = folderPath.split('/').filter(part => part.length > 0);
      const folderName = pathParts[pathParts.length - 1];
      const parentPath = pathParts.slice(0, -1).join('/');

      let parentId = 'root'; // Default to root folder

      // If there's a parent path, find or create the parent folder
      if (parentPath) {
        const parentResult = await this.createFolder('/' + parentPath);
        if (!parentResult.success) {
          return parentResult;
        }
        parentId = parentResult.path || 'root';
      }

      // Check if folder already exists
      const existingFolder = await this.drive.files.list({
        q: `name='${folderName}' and mimeType='application/vnd.google-apps.folder' and '${parentId}' in parents and trashed=false`,
        fields: 'files(id, name)',
        spaces: 'drive'
      });

      if (existingFolder.data.files && existingFolder.data.files.length > 0) {
        return { success: true, path: existingFolder.data.files[0].id };
      }

      // Create the folder
      const folderMetadata = {
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId]
      };

      const folder = await this.drive.files.create({
        requestBody: folderMetadata,
        fields: 'id, name'
      });

      return { success: true, path: folder.data.id };
    } catch (error: any) {
      console.error('Failed to create folder in Google Drive:', error);
      return { success: false, error: 'Failed to create folder in Google Drive' };
    }
  }

  public async uploadFile(filePath: string, fileContent: Buffer, mimeType?: string): Promise<UploadResponse> {
    try {
      if (!this.validatePath(filePath) || !this.validateFileContent(fileContent)) {
        return { success: false, error: 'Invalid file path or content' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      // Parse the path to get file name and parent folder
      const pathParts = filePath.split('/').filter(part => part.length > 0);
      const fileName = pathParts[pathParts.length - 1];
      const parentPath = pathParts.slice(0, -1).join('/');

      let parentId = 'root'; // Default to root folder

      // If there's a parent path, find or create the parent folder
      if (parentPath) {
        const parentResult = await this.createFolder('/' + parentPath);
        if (!parentResult.success) {
          return { success: false, error: parentResult.error };
        }
        parentId = parentResult.path || 'root';
      }

      // Check if file already exists
      const existingFile = await this.drive.files.list({
        q: `name='${fileName}' and '${parentId}' in parents and trashed=false`,
        fields: 'files(id, name)',
        spaces: 'drive'
      });

      let fileId: string | undefined;

      if (existingFile.data.files && existingFile.data.files.length > 0) {
        fileId = existingFile.data.files[0].id;
      }

      // Create readable stream from buffer
      const stream = new Readable();
      stream.push(fileContent);
      stream.push(null);

      const fileMetadata = {
        name: fileName,
        parents: [parentId]
      };

      const media = {
        mimeType: mimeType || 'application/octet-stream',
        body: stream
      };

      let response;
      if (fileId) {
        // Update existing file
        response = await this.drive.files.update({
          fileId: fileId,
          requestBody: fileMetadata,
          media: media,
          fields: 'id, name, size, mimeType, webViewLink'
        });
      } else {
        // Create new file
        response = await this.drive.files.create({
          requestBody: fileMetadata,
          media: media,
          fields: 'id, name, size, mimeType, webViewLink'
        });
      }

      return { 
        success: true, 
        path: response.data.id,
        metadata: {
          size: parseInt(response.data.size || '0'),
          mimeType: response.data.mimeType,
          webViewLink: response.data.webViewLink
        }
      };
    } catch (error: any) {
      console.error('🔴 Google Drive upload failed:', {
        message: error.message,
        data: error?.response?.data,
        status: error?.response?.status,
        stack: error.stack
      });
    
      return { 
        success: false, 
        error: error.message || 'Failed to upload file to Google Drive' 
      };
    }
  }

  public async getUrl(fileId: string): Promise<FileUrlResponse> {
    try {
      if (!this.validatePath(fileId)) {
        return { success: false, error: 'Invalid file ID' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      // Get file metadata
      const file = await this.drive.files.get({
        fileId: fileId,
        fields: 'id, name, size, mimeType, webViewLink'
      });

      // For Google Drive, we'll use the webViewLink as the public URL
      // Note: This requires the file to be publicly accessible
      const publicUrl = file.data.webViewLink;

      if (!publicUrl) {
        // If no public URL, we need to make the file publicly accessible
        await this.drive.permissions.create({
          fileId: fileId,
          requestBody: {
            role: 'reader',
            type: 'anyone'
          }
        });

        // Get the updated file with public URL
        const updatedFile = await this.drive.files.get({
          fileId: fileId,
          fields: 'id, name, size, mimeType, webViewLink'
        });

        return { 
          success: true, 
          link: updatedFile.data.webViewLink,
          metadata: updatedFile.data as FileMetadata
        };
      }

      return { 
        success: true, 
        link: publicUrl,
        metadata: file.data as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to get file URL from Google Drive:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to get file URL from Google Drive' 
      };
    }
  }

  public async deleteFile(fileId: string): Promise<DeleteResponse> {
    try {
      if (!this.validatePath(fileId)) {
        return { success: false, error: 'Invalid file ID' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      // Get file metadata before deletion
      const file = await this.drive.files.get({
        fileId: fileId,
        fields: 'id, name, size, mimeType'
      });

      // Delete the file (move to trash)
      await this.drive.files.delete({
        fileId: fileId
      });

      return { 
        success: true, 
        metadata: file.data as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to delete file from Google Drive:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to delete file from Google Drive' 
      };
    }
  }

  public async getFileMetadata(fileId: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      if (!this.validatePath(fileId)) {
        return { success: false, error: 'Invalid file ID' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      const file = await this.drive.files.get({
        fileId: fileId,
        fields: 'id, name, size, mimeType, webViewLink, createdTime, modifiedTime'
      });

      return { 
        success: true, 
        metadata: file.data as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to get file metadata from Google Drive:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to get file metadata from Google Drive' 
      };
    }
  }

  public async downloadFile(fileId: string): Promise<DownloadResponse> {
    try {
      if (!this.validatePath(fileId)) {
        return { success: false, error: 'Invalid file ID' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      const response = await this.drive.files.get({
        fileId: fileId,
        alt: 'media'
      }, {
        responseType: 'arraybuffer'
      });

      const buffer = Buffer.from(response.data);

      return {
        success: true,
        data: buffer,
      };
    } catch (error: any) {
      console.error('Failed to download file from Google Drive:', error);
      return {
        success: false,
        error: error.message || 'Failed to download file from Google Drive',
      };
    }
  }

  public async listFiles(folderPath: string): Promise<ListFilesResponse> {
    try {
      if (!this.validatePath(folderPath)) {
        return { success: false, error: 'Invalid folder path' };
      }

      if (!this.drive) {
        return { success: false, error: 'Google Drive client not initialized' };
      }

      // For Google Drive, we need to find the folder ID first
      // This is a simplified implementation - in practice, you might want to cache folder IDs
      const folderId = 'root'; // Default to root for now

      const response = await this.drive.files.list({
        q: `'${folderId}' in parents and trashed=false`,
        fields: 'files(id, name, mimeType)',
        spaces: 'drive'
      });

      const files = response.data.files
        ?.filter((file: any) => file.mimeType !== 'application/vnd.google-apps.folder')
        .map((file: any) => file.id || '')
        .filter((id: any) => id) || [];

      return {
        success: true,
        files,
      };
    } catch (error: any) {
      console.error('Failed to list files from Google Drive:', error);
      return {
        success: false,
        error: error.message || 'Failed to list files from Google Drive',
      };
    }
  }
}

export default new GoogleDriveService(); 