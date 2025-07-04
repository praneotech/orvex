# Image Server API Documentation

## Overview
The Image Server API provides file upload, management, and retrieval services with domain-based authentication and support for multiple cloud storage providers (Dropbox and Google Drive).

**Base URL**: `http://localhost:3000` (or your deployed server URL)

## Authentication
All file-related endpoints require authentication using an API key. The API key can be provided in two ways:
- **Header**: `X-API-Key: your-api-key-here`
- **Authorization**: `Authorization: Bearer your-api-key-here`

Additionally, all requests must include the `Origin` header that matches one of your authorized domains.

## File Management Endpoints

### 1. Upload File
**POST** `/api/files/upload`

Upload a file to the server. Files are stored in Dropbox and metadata is saved in the database.

#### Headers
```
X-API-Key: your-api-key-here
Origin: https://yourdomain.com
Content-Type: multipart/form-data
```

#### Request Body
- `file` (required): The file to upload (max 10MB)
- `storageProvider` (optional): Storage provider to use (`DROPBOX` or `GOOGLE_DRIVE`). Defaults to `DROPBOX` if not specified.

#### Supported File Types
- **Images**: `image/*` (jpg, png, gif, etc.)
- **Videos**: `video/*` (mp4, avi, mov, etc.)
- **Audio**: `audio/*` (mp3, wav, etc.)
- **Documents**: `application/pdf`, text files, documents
- **Other**: Any other file type

#### Response
**Success (201)**
```json
{
  "message": "File uploaded successfully",
  "file": {
    "id": "uuid-file-id",
    "fileName": "example.jpg",
    "type": "IMAGE",
    "mimeType": "image/jpeg",
    "uploadedAt": "2024-01-01T00:00:00.000Z",
    "isPublic": false,
    "size": 1024000,
    "metadata": {
      "originalName": "example.jpg",
      "size": 1024000,
      "uploadedAt": "2024-01-01T00:00:00.000Z",
      "extension": "jpg",
      "dimensions": {
        "width": 1920,
        "height": 1080
      }
    }
  },
          "storageProvider": "DROPBOX",
        "storagePath": "/user-id/domain-id/uuid-file-id.jpg"
}
```

**Error (400)**
```json
{
  "error": "No file provided"
}
```

**Error (401)**
```json
{
  "error": "Unauthorized",
  "message": "API key is required"
}
```

**Error (403)**
```json
{
  "error": "Domain not authorized for this user"
}
```

### 2. Delete File
**DELETE** `/api/files/:fileId`

Delete a file from both Dropbox storage and the database.

#### Headers
```
X-API-Key: your-api-key-here
Origin: https://yourdomain.com
```

#### Path Parameters
- `fileId` (required): The UUID of the file to delete

#### Response
**Success (200)**
```json
{
  "message": "File deleted successfully",
  "file": {
    "id": "uuid-file-id",
    "fileName": "example.jpg",
    "type": "IMAGE",
    "mimeType": "image/jpeg",
    "uploadedAt": "2024-01-01T00:00:00.000Z",
    "isPublic": false,
    "metadata": {
      "originalName": "example.jpg",
      "size": 1024000,
      "uploadedAt": "2024-01-01T00:00:00.000Z",
      "extension": "jpg",
      "dimensions": {
        "width": 1920,
        "height": 1080
      }
    }
  }
}
```

**Error (404)**
```json
{
  "error": "File not found"
}
```

### 3. List Files
**GET** `/api/files/all`

Get a paginated list of all files for the authenticated domain.

#### Headers
```
X-API-Key: your-api-key-here
Origin: https://yourdomain.com
```

#### Query Parameters
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 100)

#### Response
**Success (200)**
```json
{
  "files": [
    {
      "id": "uuid-file-id",
      "fileName": "example.jpg",
      "type": "IMAGE",
      "mimeType": "image/jpeg",
      "uploadedAt": "2024-01-01T00:00:00.000Z",
      "isPublic": false,
      "metadata": {
        "originalName": "example.jpg",
        "size": 1024000,
        "uploadedAt": "2024-01-01T00:00:00.000Z",
        "extension": "jpg",
        "dimensions": {
          "width": 1920,
          "height": 1080
        }
      },
      "storageProvider": "DROPBOX",
      "storageId": "/user-id/domain-id/uuid-file-id.jpg"
    }
  ],
  "pagination": {
    "total": 50,
    "page": 1,
    "limit": 20,
    "totalPages": 3
  }
}
```

### 4. Get File URL
**GET** `/api/files/:fileId/url`

Get a temporary download URL for a file (valid for 4 hours).

#### Headers
```
X-API-Key: your-api-key-here
Origin: https://yourdomain.com
```

#### Path Parameters
- `fileId` (required): The UUID of the file

#### Response
**Success (200)**
```json
{
  "url": "https://dl.dropboxusercontent.com/...",
  "expiresAt": "2024-01-01T04:00:00.000Z",
  "file": {
    "id": "uuid-file-id",
    "fileName": "example.jpg",
    "type": "IMAGE",
    "mimeType": "image/jpeg",
    "uploadedAt": "2024-01-01T00:00:00.000Z",
    "isPublic": false,
    "metadata": {
      "originalName": "example.jpg",
      "size": 1024000,
      "uploadedAt": "2024-01-01T00:00:00.000Z",
      "extension": "jpg",
      "dimensions": {
        "width": 1920,
        "height": 1080
      }
    }
  }
}
```

## User Management Endpoints

*Note: User management endpoints are only accessible from localhost for security.*

### 1. Create User
**POST** `/api/users/create`

Create a new user with an API key and optional domains.

#### Request Body
```json
{
  "name": "user-name",
  "domains": ["example.com", "www.example.com"]
}
```

#### Response
**Success (201)**
```json
{
  "message": "User created successfully",
  "user": {
    "id": "user-uuid",
    "name": "user-name",
    "apiKey": "generated-api-key",
    "domains": [
      {
        "id": "domain-uuid",
        "value": "example.com",
        "createdAt": "2024-01-01T00:00:00.000Z"
      }
    ]
  },
  "folderInfo": {
    "success": true,
    "path": "/user-uuid"
  }
}
```

**Error (409)**
```json
{
  "error": "User with this name already exists"
}
```

### 2. Add Domains
**POST** `/api/users/:userId/domains`

Add domains to an existing user.

#### Path Parameters
- `userId` (required): The UUID of the user

#### Request Body
```json
{
  "domains": ["newdomain.com", "www.newdomain.com"]
}
```

#### Response
**Success (200)**
```json
{
  "message": "Domains added successfully",
  "user": {
    "id": "user-uuid",
    "name": "user-name",
    "domains": [
      {
        "id": "domain-uuid-1",
        "value": "example.com",
        "createdAt": "2024-01-01T00:00:00.000Z"
      },
      {
        "id": "domain-uuid-2",
        "value": "newdomain.com",
        "createdAt": "2024-01-01T00:00:00.000Z"
      }
    ]
  },
  "addedCount": 1
}
```

**Error (409)**
```json
{
  "error": "Domains already exist: newdomain.com"
}
```

### 3. Get Domains
**GET** `/api/users/:userId/domains`

Get all domains for a user.

#### Path Parameters
- `userId` (required): The UUID of the user

#### Response
**Success (200)**
```json
{
  "message": "Domains retrieved successfully",
  "domains": [
    {
      "id": "domain-uuid",
      "value": "example.com",
      "createdAt": "2024-01-01T00:00:00.000Z"
    }
  ]
}
```

### 4. Get API Key
**GET** `/api/users/apikey`

Get a user's API key by user ID or name.

#### Query Parameters
- `userId` (optional): The UUID of the user
- `name` (optional): The name of the user

*Note: Either `userId` or `name` must be provided.*

#### Response
**Success (200)**
```json
{
  "message": "API key retrieved successfully",
  "user": {
    "id": "user-uuid",
    "name": "user-name",
    "apiKey": "user-api-key"
  }
}
```

**Error (400)**
```json
{
  "error": "Either userId or name is required",
  "example": "/api/users/apikey?userId=xxx or /api/users/apikey?name=xxx"
}
```

## Error Responses

All endpoints may return the following error responses:

### 400 Bad Request
```json
{
  "error": "Error description"
}
```

### 401 Unauthorized
```json
{
  "error": "Unauthorized",
  "message": "API key is required"
}
```

### 403 Forbidden
```json
{
  "error": "Forbidden",
  "message": "Domain not authorized for this API key"
}
```

### 404 Not Found
```json
{
  "error": "Resource not found"
}
```

### 409 Conflict
```json
{
  "error": "Resource already exists"
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal server error",
  "message": "Error details"
}
```

## File Types

The API supports the following file types:

- **IMAGE**: All image formats (jpg, png, gif, webp, etc.)
- **VIDEO**: All video formats (mp4, avi, mov, etc.)
- **AUDIO**: All audio formats (mp3, wav, etc.)
- **DOCUMENT**: PDFs, text files, and documents
- **OTHER**: Any other file type

## Rate Limits

- File uploads are limited to 10MB per file
- File names are limited to 255 characters
- Pagination defaults to 20 items per page

## CORS

The API supports CORS for authorized domains. The server validates the `Origin` header against registered domains in the database.

## Storage Providers

The API supports multiple cloud storage providers:

### Dropbox
- Files are stored using Dropbox API
- File paths are stored as Dropbox paths
- Temporary download links are generated for file access

### Google Drive
- Files are stored using Google Drive API
- File IDs are stored as Google Drive file IDs
- Public sharing links are generated for file access

## Examples

### Upload an Image to Dropbox (Default)
```bash
curl -X POST http://localhost:3000/api/files/upload \
  -H "X-API-Key: your-api-key" \
  -H "Origin: https://yourdomain.com" \
  -F "file=@image.jpg"
```

### Upload an Image to Google Drive
```bash
curl -X POST http://localhost:3000/api/files/upload \
  -H "X-API-Key: your-api-key" \
  -H "Origin: https://yourdomain.com" \
  -F "file=@image.jpg" \
  -F "storageProvider=GOOGLE_DRIVE"
```

### Get File List
```bash
curl -X GET "http://localhost:3000/api/files/all?page=1&limit=10" \
  -H "X-API-Key: your-api-key" \
  -H "Origin: https://yourdomain.com"
```

### Get File URL
```bash
curl -X GET http://localhost:3000/api/files/file-uuid/url \
  -H "X-API-Key: your-api-key" \
  -H "Origin: https://yourdomain.com"
```

### Create User (Localhost Only)
```bash
curl -X POST http://localhost:3000/api/users/create \
  -H "Content-Type: application/json" \
  -d '{
    "name": "myuser",
    "domains": ["example.com", "www.example.com"]
  }'
``` 