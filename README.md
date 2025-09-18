# Secure File Storage Web App

This project is a secure file storage web application that allows users to register, log in, upload, download, and share files securely using AWS services. It is built with HTML, CSS, and JavaScript, and leverages AWS Cognito for authentication, S3 for file storage, and DynamoDB for metadata management.

## Features
- User registration and login with AWS Cognito
- Secure file upload and download to AWS S3
- File sharing with other registered users
- File metadata management using AWS DynamoDB
- Responsive and user-friendly interface

## Technologies Used
- HTML, CSS, JavaScript (Vanilla)
- AWS Cognito (User Pools & Identity Pools)
- AWS S3 (Simple Storage Service)
- AWS DynamoDB
- Amazon Cognito Identity JS SDK
- AWS SDK for JavaScript (v2 or v3)

## Project Structure
```
index.html         # Main HTML file
styles.css         # Stylesheet
script.js          # Main JavaScript logic
README.md          # Project documentation (this file)
```

## Setup Instructions

### 1. Clone the Repository
```
git clone <your-repo-url>
cd secure_file_storage _working v1.1
```

### 2. Set Up AWS Resources
You need to create and configure the following AWS resources:
- **Cognito User Pool**: For user authentication
- **Cognito Identity Pool**: For federated identities and AWS credentials
- **S3 Bucket**: For storing user files
- **DynamoDB Tables**: For storing file metadata and sharing information

Update the placeholders in `script.js` with your actual AWS resource values:
```
const poolData = {
    UserPoolId: 'YOUR_COGNITO_USER_POOL_ID',
    ClientId: 'YOUR_COGNITO_CLIENT_ID'
};
const S3_BUCKET = 'YOUR_S3_BUCKET_NAME';
const S3_REGION = 'YOUR_S3_REGION';
const IDENTITY_POOL_ID = 'YOUR_COGNITO_IDENTITY_POOL_ID';
const DYNAMODB_TABLE_FILES = 'YOUR_DYNAMODB_FILES_TABLE_NAME';
const DYNAMODB_TABLE_SHARES = 'YOUR_DYNAMODB_SHARES_TABLE_NAME';
```

### 3. Install Dependencies
This project uses CDN links for AWS SDKs and Cognito libraries. No local installation is required. Ensure you have an internet connection.

### 4. Run the Application
Simply open `index.html` in your web browser. No server setup is required as all logic runs client-side.

## Usage
1. Register a new account using your email and password.
2. Log in with your credentials.
3. Upload files to your secure S3 bucket.
4. Download or share files with other users.
5. Shared files will appear in the shared files section.

## Security Notes
- Do NOT commit your real AWS credentials or sensitive information to public repositories.
- All AWS resource identifiers in `script.js` are placeholders. Replace them with your own.
- For production, consider using environment variables or a secure backend to manage credentials.

## License
This project is provided for educational purposes. Please review AWS pricing and security best practices before deploying in production.

## Author
Aditya Nitin Shinde


##Project Demo Link: https://shorturl.at/AnJEL
