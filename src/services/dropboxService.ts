import dotenv from 'dotenv';
import { Dropbox } from 'dropbox';
import { files } from 'dropbox/types/dropbox_types';

import { BaseStorageProvider, FileMetadata, UploadResponse, FileUrlResponse, DeleteResponse, DownloadResponse, ListFilesResponse } from '../types/storageTypes';

dotenv.config();

interface Config {
  dropboxRefreshToken: string;
  dropboxAppKey: string;
  dropboxAppSecret: string;
}

class DropboxService extends BaseStorageProvider {
  private dropbox: Dropbox | null = null;
  private config!: Config;
  private available: boolean = false;

  constructor() {
    super();
    try {
      const refreshToken = process.env.DROPBOX_REFRESH_TOKEN;
      const appKey = process.env.DROPBOX_APP_KEY;
      const appSecret = process.env.DROPBOX_APP_SECRET;

      if (!refreshToken) {
        throw new Error('DROPBOX_REFRESH_TOKEN is not set in environment variables');
      }
      if (!appKey) {
        throw new Error('DROPBOX_APP_KEY is not set in environment variables');
      }
      if (!appSecret) {
        throw new Error('DROPBOX_APP_SECRET is not set in environment variables');
      }

      this.config = {
        dropboxRefreshToken: refreshToken,
        dropboxAppKey: appKey,
        dropboxAppSecret: appSecret
      };
      
      this.dropbox = new Dropbox({
        refreshToken: this.config.dropboxRefreshToken,
        clientId: this.config.dropboxAppKey,
        clientSecret: this.config.dropboxAppSecret
      });
      
      this.available = true;
    } catch (error: any) {
      console.error('Failed to initialize Dropbox service:', error);
      this.available = false;
    }
  }

  public getProviderName(): string {
    return 'Dropbox';
  }

  public isAvailable(): boolean {
    return this.available && this.dropbox !== null;
  }

  public async createFolder(folderPath: string): Promise<{ success: boolean; path?: string; error?: string }> {
    try {
      if (!this.validatePath(folderPath)) {
        return { success: false, error: 'Invalid folder path' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      const response = await this.dropbox.filesCreateFolderV2({ path: folderPath });
      return { success: true, path: response.result.metadata.path_display };
    } catch (error: any) {
      console.error('Failed to create folder in Dropbox:', error);
      return { success: false, error: 'Failed to create folder in Dropbox' };
    }
  }

  public async uploadFile(filePath: string, fileContent: Buffer, mimeType?: string): Promise<UploadResponse> {
    try {
      if (!this.validatePath(filePath) || !this.validateFileContent(fileContent)) {
        return { success: false, error: 'Invalid file path or content' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      // Ensure path starts with a forward slash
      if (!filePath.startsWith('/')) {
        filePath = '/' + filePath;
      }

      // Check if file already exists
      try {
        await this.dropbox.filesGetMetadata({ path: filePath });
        // If we get here, file exists, so we'll overwrite it
      } catch (error: any) {
        if (error.status !== 409) { // 409 means file doesn't exist, which is fine
          throw error;
        }
      }

      const response = await this.dropbox.filesUpload({
        path: filePath,
        contents: fileContent,
        mode: { '.tag': 'overwrite' },
        mute: true // Don't notify on overwrite
      });

      // Get file metadata
      const metadata = await this.dropbox.filesGetMetadata({
        path: filePath
      });

      // Ensure we have file metadata
      if (metadata.result['.tag'] !== 'file') {
        throw new Error('Expected file metadata but got folder or deleted metadata');
      }

      const fileMetadata = metadata.result as files.FileMetadataReference;

      return { 
        success: true, 
        path: response.result.path_display,
        metadata: {
          size: fileMetadata.size,
          lastModified: fileMetadata.server_modified
        }
      };
    } catch (error: any) {
      console.error('Failed to upload file to Dropbox:', error);
      
      // Handle specific error cases
      if (error.status === 409) {
        return { 
          success: false, 
          error: 'File already exists and cannot be overwritten' 
        };
      } else if (error.status === 403) {
        return { 
          success: false, 
          error: 'Permission denied to upload to this location' 
        };
      } else if (error.status === 400) {
        return { 
          success: false, 
          error: 'Invalid file path or content' 
        };
      }

      return { 
        success: false, 
        error: error.message || 'Failed to upload file to Dropbox' 
      };
    }
  }

  public async getUrl(filePath: string): Promise<FileUrlResponse> {
    try {
      if (!this.validatePath(filePath)) {
        return { success: false, error: 'Invalid file path' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      const response = await this.dropbox.filesGetTemporaryLink({
        path: filePath
      });

      return { 
        success: true, 
        link: response.result.link,
        metadata: response.result.metadata as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to get temporary link from Dropbox:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to get file link from Dropbox' 
      };
    }
  }

  public async deleteFile(filePath: string): Promise<DeleteResponse> {
    try {
      if (!this.validatePath(filePath)) {
        return { success: false, error: 'Invalid file path' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      // Ensure path starts with a forward slash
      if (!filePath.startsWith('/')) {
        filePath = '/' + filePath;
      }

      // First check if the file exists
      try {
        await this.dropbox.filesGetMetadata({ path: filePath });
      } catch (error: any) {
        if (error.status === 409) {
          throw new Error('File or folder not found');
        }
        throw error;
      }

      const response = await this.dropbox.filesDeleteV2({
        path: filePath
      });

      return { 
        success: true, 
        metadata: response.result.metadata as FileMetadata
      };
    } catch (error: any) {
      console.error('Failed to delete file from Dropbox:', error);
      
      // Handle specific error cases
      if (error.status === 409) {
        return { 
          success: false, 
          error: 'File or folder not found' 
        };
      } else if (error.status === 403) {
        return { 
          success: false, 
          error: 'Permission denied to delete this file' 
        };
      } else if (error.status === 400) {
        return { 
          success: false, 
          error: 'Invalid file path' 
        };
      }

      return { 
        success: false, 
        error: error.message || 'Failed to delete file from Dropbox' 
      };
    }
  }

  public async getFileMetadata(filePath: string): Promise<{ success: boolean; error?: string; metadata?: FileMetadata }> {
    try {
      if (!this.validatePath(filePath)) {
        return { success: false, error: 'Invalid file path' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      // Ensure path starts with a forward slash
      if (!filePath.startsWith('/')) {
        filePath = '/' + filePath;
      }

      const response = await this.dropbox.filesGetMetadata({ path: filePath });
      
      // Check if it's a file
      if (response.result['.tag'] !== 'file') {
        return { success: false, error: 'Path does not point to a file' };
      }
      
      const fileMetadata = response.result as files.FileMetadataReference;
      
      const metadata: FileMetadata = {
        id: filePath,
        name: this.getFileNameFromPath(filePath),
        size: fileMetadata.size || 0,
        path: fileMetadata.path_display,
        lastModified: fileMetadata.server_modified,
      };

      return { success: true, metadata };
    } catch (error: any) {
      console.error('Failed to get file metadata from Dropbox:', error);
      return { 
        success: false, 
        error: error.message || 'Failed to get file metadata from Dropbox' 
      };
    }
  }

  public async downloadFile(filePath: string): Promise<DownloadResponse> {
    try {
      if (!this.validatePath(filePath)) {
        return { success: false, error: 'Invalid file path' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      // Ensure path starts with a forward slash
      if (!filePath.startsWith('/')) {
        filePath = '/' + filePath;
      }

      // For now, return an error as the download implementation needs more research
      return {
        success: false,
        error: 'Download functionality not yet implemented for Dropbox',
      };
    } catch (error: any) {
      console.error('Failed to download file from Dropbox:', error);
      return {
        success: false,
        error: error.message || 'Failed to download file from Dropbox',
      };
    }
  }

  public async listFiles(folderPath: string): Promise<ListFilesResponse> {
    try {
      if (!this.validatePath(folderPath)) {
        return { success: false, error: 'Invalid folder path' };
      }

      if (!this.dropbox) {
        return { success: false, error: 'Dropbox client not initialized' };
      }

      // Ensure path starts with a forward slash
      if (!folderPath.startsWith('/')) {
        folderPath = '/' + folderPath;
      }

      const response = await this.dropbox.filesListFolder({ path: folderPath });
      
      const files = response.result.entries
        .filter(entry => entry['.tag'] === 'file')
        .map(entry => entry.path_display || '');

      return {
        success: true,
        files,
      };
    } catch (error: any) {
      console.error('Failed to list files from Dropbox:', error);
      return {
        success: false,
        error: error.message || 'Failed to list files from Dropbox',
      };
    }
  }
}

export default new DropboxService(); 