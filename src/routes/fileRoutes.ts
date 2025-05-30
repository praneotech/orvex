import { Router } from 'express';
import multer from 'multer';
import { uploadFile, deleteFile, listFiles, getFileUrl } from '../controllers/fileController';
import { validateApiKeyAndDomain } from '../middleware/authMiddleware';

const router = Router();

// File Upload Configuration
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  }
});

// File upload route with authentication and file handling
router.post('/upload', 
  validateApiKeyAndDomain,
  upload.single('file'),
  uploadFile
);

// File delete route with authentication
router.delete('/:fileId',
  validateApiKeyAndDomain,
  deleteFile
);

// List files for a domain
router.get('/all',
  validateApiKeyAndDomain,
  listFiles
);

// Get file URL
router.get('/:fileId/url',
  validateApiKeyAndDomain,
  getFileUrl
);

export default router; 