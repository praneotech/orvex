#!/usr/bin/env node

/**
 * Google Drive OAuth Setup Helper
 * 
 * This script helps you set up Google Drive OAuth credentials for the Image Server.
 * Follow the steps below to get your refresh token.
 */

const readline = require('readline');
const https = require('https');
const http = require('http');
const url = require('url');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

console.log('🚀 Google Drive OAuth Setup Helper\n');
console.log('This script will help you get the necessary credentials for Google Drive integration.\n');

console.log('📋 Prerequisites:');
console.log('1. A Google Cloud Project with Google Drive API enabled');
console.log('2. OAuth 2.0 credentials (Client ID and Client Secret)');
console.log('3. Node.js installed on your system\n');

console.log('🔗 Useful Links:');
console.log('- Google Cloud Console: https://console.cloud.google.com/');
console.log('- Google Drive API: https://developers.google.com/drive/api');
console.log('- OAuth 2.0 Playground: https://developers.google.com/oauthplayground/\n');

console.log('📝 Step-by-step instructions:\n');

console.log('1. Go to Google Cloud Console (https://console.cloud.google.com/)');
console.log('2. Create a new project or select an existing one');
console.log('3. Enable the Google Drive API');
console.log('4. Go to "Credentials" and create OAuth 2.0 Client ID');
console.log('5. Set the authorized redirect URI to: http://localhost:3000/oauth/callback');
console.log('6. Note down your Client ID and Client Secret\n');

console.log('🔄 Alternative Method (OAuth Playground):');
console.log('1. Go to https://developers.google.com/oauthplayground/');
console.log('2. Click the settings icon (⚙️) in the top right');
console.log('3. Check "Use your own OAuth credentials"');
console.log('4. Enter your Client ID and Client Secret');
console.log('5. Close settings and select "Google Drive API v3"');
console.log('6. Select scopes: https://www.googleapis.com/auth/drive.file');
console.log('7. Click "Authorize APIs" and follow the flow');
console.log('8. Click "Exchange authorization code for tokens"');
console.log('9. Copy the refresh token\n');

console.log('💡 For this script to work, you need to:');
console.log('- Set up OAuth credentials with redirect URI: http://localhost:3000/oauth/callback');
console.log('- Have your Client ID and Client Secret ready\n');

rl.question('Do you want to proceed with the interactive setup? (y/n): ', (answer) => {
  if (answer.toLowerCase() !== 'y' && answer.toLowerCase() !== 'yes') {
    console.log('\n👋 Setup cancelled. You can use the OAuth Playground method instead.');
    rl.close();
    return;
  }

  rl.question('Enter your Google OAuth Client ID: ', (clientId) => {
    if (!clientId.trim()) {
      console.log('❌ Client ID is required');
      rl.close();
      return;
    }

    rl.question('Enter your Google OAuth Client Secret: ', (clientSecret) => {
      if (!clientSecret.trim()) {
        console.log('❌ Client Secret is required');
        rl.close();
        return;
      }

      console.log('\n🔐 Starting OAuth flow...');
      console.log('A browser window will open. Please authorize the application.\n');

      // Generate OAuth URL
      const oauthUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(clientId)}` +
        `&redirect_uri=${encodeURIComponent('http://localhost:3000/oauth/callback')}` +
        `&response_type=code` +
        `&scope=${encodeURIComponent('https://www.googleapis.com/auth/drive.file')}` +
        `&access_type=offline` +
        `&prompt=consent`;

      console.log('🌐 Opening browser...');
      console.log('If the browser doesn\'t open automatically, visit this URL:');
      console.log(oauthUrl);
      console.log('\n');

      // Open browser (platform-specific)
      const { exec } = require('child_process');
      const platform = process.platform;
      
      if (platform === 'darwin') {
        exec(`open "${oauthUrl}"`);
      } else if (platform === 'win32') {
        exec(`start "${oauthUrl}"`);
      } else {
        exec(`xdg-open "${oauthUrl}"`);
      }

      // Start local server to receive the callback
      const server = http.createServer((req, res) => {
        const parsedUrl = url.parse(req.url, true);
        
        if (parsedUrl.pathname === '/oauth/callback') {
          const code = parsedUrl.query.code;
          
          if (code) {
            console.log('✅ Authorization code received!');
            console.log('🔄 Exchanging for refresh token...\n');
            
            // Exchange code for refresh token
            exchangeCodeForToken(code, clientId, clientSecret, () => {
              res.writeHead(200, { 'Content-Type': 'text/html' });
              res.end(`
                <html>
                  <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                    <h2>✅ Authorization Successful!</h2>
                    <p>You can close this window and return to the terminal.</p>
                    <p>The refresh token will be displayed there.</p>
                  </body>
                </html>
              `);
              
              setTimeout(() => {
                server.close();
                rl.close();
              }, 2000);
            });
          } else {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end(`
              <html>
                <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                  <h2>❌ Authorization Failed</h2>
                  <p>No authorization code received.</p>
                  <p>Please try again.</p>
                </body>
              </html>
            `);
          }
        } else {
          res.writeHead(404);
          res.end('Not Found');
        }
      });

      server.listen(3000, () => {
        console.log('🌐 Local server started on http://localhost:3000');
        console.log('Waiting for OAuth callback...\n');
      });
    });
  });
});

function exchangeCodeForToken(code, clientId, clientSecret, callback) {
  const postData = JSON.stringify({
    code: code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: 'http://localhost:3000/oauth/callback',
    grant_type: 'authorization_code'
  });

  const options = {
    hostname: 'oauth2.googleapis.com',
    port: 443,
    path: '/token',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData)
    }
  };

  const req = https.request(options, (res) => {
    let data = '';
    
    res.on('data', (chunk) => {
      data += chunk;
    });
    
    res.on('end', () => {
      try {
        const response = JSON.parse(data);
        
        if (response.refresh_token) {
          console.log('🎉 Success! Here are your credentials:\n');
          console.log('📋 Add these to your .env file:');
          console.log(`GOOGLE_CLIENT_ID=${clientId}`);
          console.log(`GOOGLE_CLIENT_SECRET=${clientSecret}`);
          console.log(`GOOGLE_REFRESH_TOKEN=${response.refresh_token}\n`);
          
          console.log('🔒 Keep these credentials secure and never commit them to version control!');
          console.log('📖 See the README.md for more information about Google Drive setup.\n');
        } else {
          console.log('❌ Failed to get refresh token');
          console.log('Response:', response);
        }
      } catch (error) {
        console.log('❌ Error parsing response:', error);
        console.log('Raw response:', data);
      }
      
      callback();
    });
  });

  req.on('error', (error) => {
    console.log('❌ Error exchanging code for token:', error);
    callback();
  });

  req.write(postData);
  req.end();
} 