# Internal Image Server

## Steps

- Setup the `.env` file.

- First, run the `docker-pg.sh` file using `./docker-pg.sh`. If there is a permission denied error, then first run `chmod +x docker-pg.sh` followed by `./docker-pg.sh`.

- After that, let's setup the database.

```bash
npx prisma generate
npx prisma db push
```

- Now, run the `dev` or `build` commands.
```bash
# For development
npm run dev

# For production build
npm run build
```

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
