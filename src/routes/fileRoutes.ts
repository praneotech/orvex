import { Router } from 'express';
import multer from 'multer';
import { uploadFile, deleteFile, listFiles, getFileUrl } from '../controllers/fileController';
import { validateApiKey } from '../middleware/authMiddleware';
import { listFolders } from '../controllers/fileController';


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
  validateApiKey,
  upload.single('file'),
  uploadFile
);

// File delete route with authentication
router.delete('/:fileId',
  validateApiKey,
  deleteFile
);

// List all files in a specific folder (?folder=xyz)
router.get('/all',
  validateApiKey,
  listFiles
);

// Get file URL
router.get('/:fileId/url',
  validateApiKey,
  getFileUrl
);


router.get('/folders',
  validateApiKey,
  listFolders
);
export default router; 