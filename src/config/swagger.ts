import swaggerJsdoc from 'swagger-jsdoc';

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Internal Image Server API',
      version: '1.0.0',
      description: 'A secure image and file server with multi-provider storage support',
      contact: {
        name: 'API Support',
        email: 'support@yourcompany.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
      {
        url: 'https://api.yourcompany.com',
        description: 'Production server',
      },
    ],
    components: {
      securitySchemes: {
        BearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'SuperAdmin JWT token',
        },
        ApiKeyAuth: {
          type: 'apiKey',
          in: 'header',
          name: 'X-API-Key',
          description: 'User API key for authentication',
        },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: {
            error: {
              type: 'string',
              description: 'Error message',
            },
          },
        },
        Success: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: true,
            },
            message: {
              type: 'string',
              description: 'Success message',
            },
          },
        },
        User: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            name: {
              type: 'string',
            },
            domains: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Domain',
              },
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
            },
            _count: {
              type: 'object',
              properties: {
                domains: {
                  type: 'integer',
                  description: 'Number of domains for this user',
                },
              },
            },
          },
        },
        Domain: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            value: {
              type: 'string',
              example: 'example.com',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        CreateUserResponse: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            name: {
              type: 'string',
            },
            apiKey: {
              type: 'string',
              description: 'API key (only shown during creation)',
            },
            recoveryKey: {
              type: 'string',
              description: 'Recovery key for API key recovery (only shown during creation)',
            },
            domains: {
              type: 'array',
              items: {
                $ref: '#/components/schemas/Domain',
              },
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        Pagination: {
          type: 'object',
          properties: {
            page: {
              type: 'integer',
              description: 'Current page number',
              example: 1,
            },
            limit: {
              type: 'integer',
              description: 'Number of items per page',
              example: 10,
            },
            total: {
              type: 'integer',
              description: 'Total number of items',
              example: 50,
            },
            totalPages: {
              type: 'integer',
              description: 'Total number of pages',
              example: 5,
            },
            hasNext: {
              type: 'boolean',
              description: 'Whether there is a next page',
              example: true,
            },
            hasPrev: {
              type: 'boolean',
              description: 'Whether there is a previous page',
              example: false,
            },
          },
        },
        File: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              format: 'uuid',
            },
            fileName: {
              type: 'string',
            },
            mimeType: {
              type: 'string',
              example: 'image/jpeg',
            },
            fileSize: {
              type: 'integer',
              description: 'File size in bytes',
            },
            type: {
              type: 'string',
              enum: ['IMAGE', 'DOCUMENT', 'VIDEO', 'AUDIO', 'OTHER'],
            },
            storageProvider: {
              type: 'string',
              enum: ['DROPBOX', 'GOOGLE_DRIVE', 'CLOUDFLARE_R2'],
            },
            isProtected: {
              type: 'boolean',
              description: 'Whether file is encrypted',
            },
            uploadedAt: {
              type: 'string',
              format: 'date-time',
            },
          },
        },
        SuperAdminLogin: {
          type: 'object',
          required: ['email', 'password'],
          properties: {
            email: {
              type: 'string',
              format: 'email',
              example: 'admin@yourcompany.com',
            },
            password: {
              type: 'string',
              example: 'secure_password',
            },
          },
        },
        CreateUser: {
          type: 'object',
          required: ['userName', 'domains'],
          properties: {
            userName: {
              type: 'string',
              example: 'user1',
            },
            domains: {
              type: 'array',
              items: {
                type: 'string',
              },
              example: ['example.com', 'sub.example.com'],
              description: 'Array of domain strings (can be empty)',
            },
          },
        },
        RecoverApiKey: {
          type: 'object',
          required: ['userId', 'recoveryKey'],
          properties: {
            userId: {
              type: 'string',
              format: 'uuid',
              example: '123e4567-e89b-12d3-a456-426614174000',
              description: 'User ID (UUID)',
            },
            recoveryKey: {
              type: 'string',
              description: 'Recovery key provided during user creation',
            },
          },
        },
      },
    },
    tags: [
      {
        name: 'SuperAdmin',
        description: 'SuperAdmin operations (authentication, user management)',
      },
      {
        name: 'Users',
        description: 'User operations (file management)',
      },
      {
        name: 'Files',
        description: 'File operations (upload, download, delete)',
      },
    ],
  },
  apis: [
    './src/routes/*.ts',
    './src/routes/*.js',
  ],
};

export const specs = swaggerJsdoc(options); 