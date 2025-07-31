# Internal Image Server

A modern image and file server with support for multiple cloud storage providers (Dropbox, Google Drive, and Cloudflare R2).

## 📚 API Documentation

Interactive API documentation is available at:
- **Swagger UI**: `http://localhost:3000/api-docs`
- **OpenAPI JSON**: `http://localhost:3000/api-docs.json`

The documentation includes:
- ✅ All API endpoints with examples
- ✅ Request/response schemas
- ✅ Authentication methods
- ✅ Interactive testing interface

## Features

- **Multi-Provider Storage**: Support for both Dropbox and Google Drive
- **Domain-Based Authentication**: Secure API access with domain validation
- **File Management**: Upload, download, delete, and list files
- **User Management**: Create users and manage their domains
- **RESTful API**: Clean and intuitive API endpoints
- **TypeScript**: Full TypeScript support with type safety
- **PostgreSQL**: Robust database with Prisma ORM

## Quick Start

### 1. Environment Setup

Copy the example environment file and configure your settings:

```bash
cp example.txt .env
```

Edit the `.env` file with your actual values (see [Environment Variables](#environment-variables) section).

### 2. Database Setup

Start the PostgreSQL database using Docker Compose:

**Why Docker Compose?**
- ✅ **Easy Management**: Simple `up/down` commands
- ✅ **Health Checks**: Automatic database readiness verification
- ✅ **Volume Persistence**: Data survives container restarts
- ✅ **Environment Variables**: Automatic configuration from `.env`
- ✅ **Development Ready**: Optional pgAdmin for database management
- ✅ **Simple Setup**: No complex initialization scripts needed

```bash
# Start PostgreSQL with Docker Compose
docker-compose up -d postgres

# Check if the database is ready
docker-compose ps postgres

# View database logs
docker-compose logs postgres

# Stop the database
docker-compose down

# Stop and remove volumes (WARNING: This will delete all data)
docker-compose down -v
```

Setup the database schema:

```bash
npx prisma generate
npx prisma db push
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Run the Application

```bash
# For development
npm run dev

# For production build
npm run build
npm start
```

## Storage Provider Setup

### Dropbox Setup

1. Go to [Dropbox App Console](https://www.dropbox.com/developers/apps)
2. Create a new app with "Full Dropbox" access
3. Generate an access token or refresh token
4. Add the credentials to your `.env` file:
   ```
   DROPBOX_APP_KEY=your_app_key
   DROPBOX_APP_SECRET=your_app_secret
   DROPBOX_REFRESH_TOKEN=your_refresh_token
   ```

### Google Drive Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing one
3. Enable the Google Drive API
4. Create OAuth 2.0 credentials
5. Generate a refresh token using the OAuth flow
6. Add the credentials to your `.env` file:
   ```
   GOOGLE_CLIENT_ID=your_client_id
   GOOGLE_CLIENT_SECRET=your_client_secret
   GOOGLE_REFRESH_TOKEN=your_refresh_token
   ```

**Note**: For Google Drive, you'll need to complete the OAuth 2.0 flow to get a refresh token. You can use the provided setup script or tools like [Google OAuth Playground](https://developers.google.com/oauthplayground/).

### Quick Google Drive Setup

Use the provided setup script to get your Google Drive credentials:

```bash
npm run setup-google-drive
```

This script will guide you through the OAuth flow and provide the necessary credentials for your `.env` file.

## Environment Variables

| Variable | Description | Required | Default |
|----------|-------------|----------|---------|
| `DATABASE_URL` | PostgreSQL connection string | Yes | - |
| `PORT` | Server port | No | 3000 |
| `DROPBOX_APP_KEY` | Dropbox app key | Yes* | - |
| `DROPBOX_APP_SECRET` | Dropbox app secret | Yes* | - |
| `DROPBOX_REFRESH_TOKEN` | Dropbox refresh token | Yes* | - |
| `GOOGLE_CLIENT_ID` | Google OAuth client ID | Yes* | - |
| `GOOGLE_CLIENT_SECRET` | Google OAuth client secret | Yes* | - |
| `GOOGLE_REFRESH_TOKEN` | Google OAuth refresh token | Yes* | - |
| `DEFAULT_STORAGE_PROVIDER` | Default storage provider | No | DROPBOX |

*At least one storage provider must be configured.

## Running the Application

### Development Mode
When running in development mode (`npm run dev`), the application will:
- Start on port 3000 by default
- Enable hot-reloading for development
- Show detailed error messages
- Use development environment variables

### Production Mode
After building the application (`npm run build`), you can run it in production mode:

```bash
# Start the production server
npm start
```

The production server will:
- Start on port 3000 by default (can be changed using PORT environment variable)
- Use optimized production build
- Use production environment variables
- Have better performance and security settings

### Running in Background with PM2
For production deployments, it's recommended to use PM2 to run the application in the background:

```bash
# Install PM2 globally
npm install -g pm2

# Start the application with PM2
pm2 start dist/index.js --name "internal-image-server"

# Other useful PM2 commands
pm2 list                    # List all processes
pm2 logs internal-image-server  # View logs
pm2 stop internal-image-server  # Stop the application
pm2 restart internal-image-server  # Restart the application
pm2 delete internal-image-server  # Remove from PM2
pm2 save                    # Save the current process list
pm2 startup                 # Generate startup script
```

PM2 provides:
- Process management and monitoring
- Automatic restarts on crashes
- Load balancing (if needed)
- Log management
- Startup script generation
- Process metrics

### Environment Variables
Make sure your `.env` file is properly configured before running the application:

### Docker Support
The application can be run using Docker with a multi-stage build process that optimizes the image size and security.

## Security Features

### File Encryption
- **AES-256-GCM Encryption**: All protected files are encrypted using industry-standard AES-256-GCM encryption
- **Per-File Keys**: Each file gets its own unique encryption key for enhanced security
- **Key Encryption**: File keys are encrypted with the user's master key derived from their API key
- **Zero-Knowledge**: Even administrators cannot access encrypted file contents

### API Key Recovery System
- **Secure Recovery**: Users can recover their API key using a recovery key
- **Key Regeneration**: Both API key and recovery key are regenerated during recovery for enhanced security
- **File Accessibility**: All encrypted files remain accessible after recovery through automatic re-encryption
- **Master Key Consistency**: The system ensures file keys are re-encrypted with the new API key's master key

### Domain-Based Access Control
- **Domain Validation**: Files are scoped to specific domains for isolation
- **Multi-Domain Support**: Users can manage multiple domains with proper access control
- **API Key Authentication**: Secure API key-based authentication for all operations

## User Management

### Create User
```bash
# Create a new user with optional domains
curl -X POST http://localhost:3000/api/users/create \
  -H "Content-Type: application/json" \
  -d '{
    "name": "John Doe",
    "domains": ["example.com", "sub.example.com"]
  }'
```

Response:
```json
{
  "message": "User created successfully",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "John Doe",
    "apiKey": "123e4567-e89b-12d3-a456-426614174000",
    "domains": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "value": "example.com"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "value": "sub.example.com"
      }
    ]
  },
  "folderInfo": {
    "success": true,
    "path": "/550e8400-e29b-41d4-a716-446655440000"
  }
}
```

### Add Domains to User
```bash
# Add new domains to an existing user
curl -X POST http://localhost:3000/api/users/USER_ID/domains \
  -H "Content-Type: application/json" \
  -d '{
    "domains": ["newdomain.com", "another-domain.com"]
  }'
```

Response:
```json
{
  "message": "Domains added successfully",
  "user": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "name": "John Doe",
    "domains": [
      {
        "id": "550e8400-e29b-41d4-a716-446655440001",
        "value": "example.com"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "value": "sub.example.com"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440003",
        "value": "newdomain.com"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440004",
        "value": "another-domain.com"
      }
    ]
  },
  "addedCount": 2
}
```

### List User Domains
```bash
# Get all domains for a user
curl -X GET http://localhost:3000/api/users/USER_ID/domains
```

Response:
```json
{
  "domains": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440001",
      "value": "example.com"
    },
    {
      "id": "550e8400-e29b-41d4-a716-446655440002",
      "value": "sub.example.com"
    }
  ]
}
```

Note: Replace `USER_ID` with the actual user ID in the examples above.

## API Endpoints

### File Upload
```bash
# Upload a file
curl -X POST http://localhost:3000/api/files/upload \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Origin: YOUR_DOMAIN" \
  -F "file=@/path/to/your/file.jpg"
```

Response:
```json
{
  "message": "File uploaded successfully",
  "file": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "fileName": "example.jpg",
    "type": "IMAGE",
    "mimeType": "image/jpeg",
    "uploadedAt": "2024-03-20T10:30:00Z",
    "isPublic": false,
    "size": 1024000,
    "metadata": {
      "originalName": "example.jpg",
      "size": 1024000,
      "uploadedAt": "2024-03-20T10:30:00Z",
      "extension": "jpg",
      "dimensions": {
        "width": 1920,
        "height": 1080
      }
    }
  },
  "dropboxPath": "/user-id/domain-id/550e8400-e29b-41d4-a716-446655440000.jpg"
}
```

### List Files
```bash
# List files for a domain with pagination
curl -X GET "http://localhost:3000/api/files/domain/YOUR_DOMAIN_ID?page=1&limit=20" \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Origin: YOUR_DOMAIN"
```

Response:
```json
{
  "files": [
    {
      "id": "550e8400-e29b-41d4-a716-446655440000",
      "fileName": "example.jpg",
      "type": "IMAGE",
      "mimeType": "image/jpeg",
      "uploadedAt": "2024-03-20T10:30:00Z",
      "isPublic": false,
      "metadata": {
        "originalName": "example.jpg",
        "size": 1024000,
        "uploadedAt": "2024-03-20T10:30:00Z",
        "extension": "jpg",
        "dimensions": {
          "width": 1920,
          "height": 1080
        }
      }
    }
  ],
  "pagination": {
    "total": 1,
    "page": 1,
    "limit": 20,
    "totalPages": 1
  }
}
```

### Delete File
```bash
# Delete a file by ID
curl -X DELETE http://localhost:3000/api/files/FILE_ID \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Origin: YOUR_DOMAIN"
```

Response:
```json
{
  "message": "File deleted successfully",
  "file": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "fileName": "example.jpg",
    "type": "IMAGE",
    "mimeType": "image/jpeg",
    "uploadedAt": "2024-03-20T10:30:00Z",
    "isPublic": false,
    "metadata": {
      "originalName": "example.jpg",
      "size": 1024000,
      "uploadedAt": "2024-03-20T10:30:00Z",
      "extension": "jpg",
      "dimensions": {
        "width": 1920,
        "height": 1080
      }
    }
  }
}
```

### Get File URL
```bash
# Get a temporary URL for a file
curl -X GET http://localhost:3000/api/files/FILE_ID/url \
  -H "Authorization: Bearer YOUR_API_KEY" \
  -H "Origin: YOUR_DOMAIN"
```

Response:
```json
{
  "url": "https://dl.dropboxusercontent.com/...",
  "expiresAt": "2024-03-20T14:30:00Z",
  "file": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "fileName": "example.jpg",
    "type": "IMAGE",
    "mimeType": "image/jpeg",
    "uploadedAt": "2024-03-20T10:30:00Z",
    "isPublic": false,
    "metadata": {
      "originalName": "example.jpg",
      "size": 1024000,
      "uploadedAt": "2024-03-20T10:30:00Z",
      "extension": "jpg",
      "dimensions": {
        "width": 1920,
        "height": 1080
      }
    }
  }
}
```

Note: Replace the following placeholders in the examples:
- `YOUR_API_KEY`: Your API key for authentication
- `YOUR_DOMAIN`: Your authorized domain (e.g., example.com)
- `YOUR_DOMAIN_ID`: The ID of your domain
- `FILE_ID`: The ID of the file you want to operate on
- `/path/to/your/file.jpg`: The path to the file you want to upload
