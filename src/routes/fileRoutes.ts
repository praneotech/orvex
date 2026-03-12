import { Router } from 'express';
import multer from 'multer';

import { uploadFile, deleteFile, listFiles, getFileUrl, listFolders, downloadFile, updateFile } from '../controllers/fileController';

/**
 * @swagger
 * components:
 *   schemas:
 *     FileUploadRequest:
 *       type: object
 *       properties:
 *         file:
 *           type: string
 *           format: binary
 *           description: File to upload
 *         isProtected:
 *           type: boolean
 *           description: Whether to encrypt the file
 *           example: false
 *         storageProvider:
 *           type: string
 *           enum: [DROPBOX, GOOGLE_DRIVE, CLOUDFLARE_R2]
 *           description: Storage provider to use
 *           example: CLOUDFLARE_R2
 *         domainId:
 *           type: string
 *           format: uuid
 *           description: Domain ID (required if user has multiple domains)
 *         folder:
 *           type: string
 *           description: Folder name (defaults to 'default')
 *           example: images
 *     
 *     FileUploadResponse:
 *       type: object
 *       properties:
 *         message:
 *           type: string
 *           example: File uploaded successfully
 *         file:
 *           $ref: '#/components/schemas/File'
 *         storageProvider:
 *           type: string
 *           enum: [DROPBOX, GOOGLE_DRIVE, CLOUDFLARE_R2]
 *         storagePath:
 *           type: string
 *           description: Path where file is stored
 *     
 *     FileListResponse:
 *       type: object
 *       properties:
 *         files:
 *           type: array
 *           items:
 *             $ref: '#/components/schemas/File'
 *         pagination:
 *           $ref: '#/components/schemas/Pagination'
 *     
 *     FileUrlResponse:
 *       type: object
 *       properties:
 *         url:
 *           type: string
 *           format: uri
 *           description: Temporary URL to access the file
 *         expiresAt:
 *           type: string
 *           format: date-time
 *           description: When the URL expires
 *         file:
 *           $ref: '#/components/schemas/File'
 *     
 *     FolderListResponse:
 *       type: object
 *       properties:
 *         folders:
 *           type: array
 *           items:
 *             type: object
 *             properties:
 *               id:
 *                 type: string
 *                 format: uuid
 *               name:
 *                 type: string
 *               createdAt:
 *                 type: string
 *                 format: date-time
 *               updatedAt:
 *                 type: string
 *                 format: date-time
 *               domain:
 *                 type: object
 *                 properties:
 *                   id:
 *                     type: string
 *                     format: uuid
 *                   value:
 *                     type: string
 *               _count:
 *                 type: object
 *                 properties:
 *                   files:
 *                     type: integer
 *         pagination:
 *           $ref: '#/components/schemas/Pagination'
 */

const router = Router();

// File Upload Configuration
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  }
});

/**
 * @swagger
 * /api/files/upload:
 *   post:
 *     summary: Upload a file
 *     description: Upload a file with optional encryption. Files can be encrypted for additional security.
 *     tags: [Files]
 *     security:
 *       - ApiKeyAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - file
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: File to upload (max 10MB)
 *               isProtected:
 *                 type: boolean
 *                 description: Whether to encrypt the file for additional security
 *                 example: false
 *               storageProvider:
 *                 type: string
 *                 enum: [DROPBOX, GOOGLE_DRIVE, CLOUDFLARE_R2]
 *                 description: Storage provider to use
 *                 example: CLOUDFLARE_R2
 *               domainId:
 *                 type: string
 *                 format: uuid
 *                 description: Domain ID (required if user has multiple domains)
 *               folder:
 *                 type: string
 *                 description: Folder name (can be sent in query params or form data, defaults to 'default')
 *                 example: images
 *     responses:
 *       201:
 *         description: File uploaded successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FileUploadResponse'
 *       400:
 *         description: Bad request (invalid file, size limit exceeded, etc.)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized (invalid or missing API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// File upload route with file handling
router.post('/upload', 
  upload.single('file'),
  uploadFile
);

/**
 * @swagger
 * /api/files/{fileId}:
 *   delete:
 *     summary: Delete a file
 *     description: Permanently delete a file from storage and database
 *     tags: [Files]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the file to delete
 *     responses:
 *       200:
 *         description: File deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: File deleted successfully
 *                 file:
 *                   $ref: '#/components/schemas/File'
 *       401:
 *         description: Unauthorized (invalid or missing API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden (no permission to delete this file)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: File not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
/**
 * @swagger
 * /api/files/{fileId}:
 *   put:
 *     summary: Update a file
 *     description: Replace an existing file with a new version. The old file is deleted and replaced with the new one.
 *     tags: [Files]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the file to update
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - file
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: New file to replace the existing one (max 10MB)
 *               isProtected:
 *                 type: boolean
 *                 description: Whether to encrypt the new file
 *                 example: false
 *     responses:
 *       200:
 *         description: File updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                   example: File updated successfully
 *                 file:
 *                   $ref: '#/components/schemas/File'
 *                 storageProvider:
 *                   type: string
 *                   enum: [DROPBOX, GOOGLE_DRIVE, CLOUDFLARE_R2]
 *                 storagePath:
 *                   type: string
 *                   description: Path where file is stored
 *       400:
 *         description: Bad request (invalid file, size limit exceeded, etc.)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized (invalid or missing API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden (no permission to update this file)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: File not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// File update route
router.put('/:fileId',
  upload.single('file'),
  updateFile
);

// File delete route
router.delete('/:fileId',
  deleteFile
);

/**
 * @swagger
 * /api/files/all:
 *   get:
 *     summary: List files in a folder
 *     description: Get a paginated list of files in a specific folder
 *     tags: [Files]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: query
 *         name: folder
 *         schema:
 *           type: string
 *           default: default
 *         description: Folder name to list files from
 *       - in: query
 *         name: domainId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Domain ID (required if user has multiple domains)
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Number of files per page
 *     responses:
 *       200:
 *         description: Files retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FileListResponse'
 *       400:
 *         description: Bad request (invalid pagination parameters, missing domain ID)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized (invalid or missing API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Folder not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// List all files in a specific folder (?folder=xyz)
router.get('/all',
  listFiles
);

/**
 * @swagger
 * /api/files/{fileId}/url:
 *   get:
 *     summary: Get file URL
 *     description: Get a temporary URL to access a file. For protected files, API key authentication is required.
 *     tags: [Files]
 *     parameters:
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the file to get URL for
 *       - in: header
 *         name: X-API-Key
 *         schema:
 *           type: string
 *         description: API key (required for protected files)
 *     responses:
 *       200:
 *         description: File URL retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FileUrlResponse'
 *       401:
 *         description: Unauthorized (API key required for protected files or invalid API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden (no permission to access this file)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: File not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// Get file URL
router.get('/:fileId/url',
  getFileUrl
);

/**
 * @swagger
 * /api/files/{fileId}/download:
 *   get:
 *     summary: Download a file
 *     description: Download a file. If the file is encrypted, it will be automatically decrypted using the user's API key.
 *     tags: [Files]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: path
 *         name: fileId
 *         required: true
 *         schema:
 *           type: string
 *           format: uuid
 *         description: ID of the file to download
 *     responses:
 *       200:
 *         description: File downloaded successfully
 *         content:
 *           application/octet-stream:
 *             schema:
 *               type: string
 *               format: binary
 *         headers:
 *           Content-Disposition:
 *             description: File attachment header
 *             schema:
 *               type: string
 *               example: attachment; filename="example.jpg"
 *           Content-Type:
 *             description: MIME type of the file
 *             schema:
 *               type: string
 *               example: image/jpeg
 *           Content-Length:
 *             description: Size of the file in bytes
 *             schema:
 *               type: string
 *               example: "1024"
 *       401:
 *         description: Unauthorized (invalid or missing API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden (no permission to access this file)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: File not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error or decryption failed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// Download file (with decryption for protected files)
router.get('/:fileId/download',
  downloadFile
);

/**
 * @swagger
 * /api/files/folders:
 *   get:
 *     summary: List folders
 *     description: Get a paginated list of folders for the authenticated user
 *     tags: [Files]
 *     security:
 *       - ApiKeyAuth: []
 *     parameters:
 *       - in: query
 *         name: domainId
 *         schema:
 *           type: string
 *           format: uuid
 *         description: Domain ID (required if user has multiple domains)
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           minimum: 1
 *           default: 1
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           minimum: 1
 *           maximum: 100
 *           default: 20
 *         description: Number of folders per page
 *     responses:
 *       200:
 *         description: Folders retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/FolderListResponse'
 *       400:
 *         description: Bad request (invalid pagination parameters, no domains, missing domain ID)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       401:
 *         description: Unauthorized (invalid or missing API key)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
// List folders
router.get('/folders',
  listFolders
);

export default router; 