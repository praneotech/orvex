import { User } from '@prisma/client';
import { Multer } from 'multer';

declare global {
  namespace Express {
    export interface Request {
      user?: User & {
        domains: {
          id: string;
          value: string;
          userId: string;
          createdAt: Date;
          updatedAt: Date;
        }[];
      };
      file?: Express.Multer.File;
    }
  }
}

// This export is needed to make this a module
export {}; 