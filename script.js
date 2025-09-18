// --- AWS Cognito Configuration ---
const poolData = {
    UserPoolId: 'YOUR_COGNITO_USER_POOL_ID', // e.g., ap-south-1_XXXXXXXXX
    ClientId: 'YOUR_COGNITO_CLIENT_ID' // e.g., xxxxxxxxxxxxxxxxxxxxxxxxxx
};
const userPool = new AmazonCognitoIdentity.CognitoUserPool(poolData);

// --- AWS S3 Configuration ---
const S3_BUCKET = 'YOUR_S3_BUCKET_NAME'; // e.g., my-app-bucket
const S3_REGION = 'YOUR_S3_REGION'; // e.g., ap-south-1
const IDENTITY_POOL_ID = 'YOUR_COGNITO_IDENTITY_POOL_ID'; // e.g., ap-south-1:xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx

// --- AWS DynamoDB Configuration ---
const DYNAMODB_TABLE_FILES = 'YOUR_DYNAMODB_FILES_TABLE_NAME'; // e.g., my-app-files
const DYNAMODB_TABLE_SHARES = 'YOUR_DYNAMODB_SHARES_TABLE_NAME'; // e.g., my-app-shares

// Global variables
let currentUser = null;
let s3Client = null;
let dynamoDBClient = null;
let files = [];
let sharedFiles = [];

// --- Authentication Functions ---
function login(username, password) {
    if (!username || !password) {
        showNotification('Please enter both email and password', 'error');
        return;
    }
    const authenticationDetails = new AmazonCognitoIdentity.AuthenticationDetails({
        Username: username,
        Password: password,
    });
    const userData = { Username: username, Pool: userPool };
    const cognitoUser = new AmazonCognitoIdentity.CognitoUser(userData);
    cognitoUser.getUserAttributes = cognitoUser.getUserAttributes || function(cb) { cb(null, []); };
    cognitoUser.authenticateUser(authenticationDetails, {
        onSuccess: function (result) {
            // Fetch Cognito user attributes to get the real username (not email)
            cognitoUser.getUserAttributes(function(err, attributes) {
                let realUsername = username;
                if (!err && attributes) {
                    const nameAttr = attributes.find(attr => attr.getName() === 'name');
                    if (nameAttr) realUsername = nameAttr.getValue();
                }
            currentUser = {
                    username: username, // This is usually email
                    name: realUsername, // This is the Cognito username
                    email: username,
                idToken: result.getIdToken().getJwtToken(),
                accessToken: result.getAccessToken().getJwtToken(),
                refreshToken: result.getRefreshToken().getToken(),
                    tokenTimestamp: Date.now()
            };
            localStorage.setItem('currentUser', JSON.stringify(currentUser));
                ensureAwsCredentials(showApp, function(err) {
                    showNotification('Login successful but AWS setup failed. Please try again.', 'error');
                });
            });
        },
        onFailure: function (err) {
            showNotification('Login failed: ' + err.message, 'error');
        },
    });
}

function register(username, name, email, password) {
    if (!username || !name || !email || !password) {
        showNotification('Please fill in all fields', 'error');
        return;
    }
    var attributeList = [
        new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'email', Value: email }),
        new AmazonCognitoIdentity.CognitoUserAttribute({ Name: 'name', Value: username }) // Store username in 'name'
    ];
    userPool.signUp(username, password, attributeList, null, function (err, result) {
        if (err) {
            showNotification(err.message || JSON.stringify(err), 'error');
            return;
        }
        showNotification('Registration successful! Please check your email for verification.', 'success');
        showConfirmPage(username);
    });
}

function showConfirmPage(username) {
    document.getElementById('authPage').style.display = 'none';
    document.getElementById('app').style.display = 'none';
    document.getElementById('confirmPage').style.display = 'flex';
    if (username) document.getElementById('confirmUsername').value = username;
}

function confirmRegistration() {
            const username = document.getElementById('confirmUsername').value.trim();
            const code = document.getElementById('confirmCode').value.trim();
            if (!username || !code) {
                showNotification('Please enter both username and code.', 'error');
                return;
            }
    const cognitoUser = new AmazonCognitoIdentity.CognitoUser({ Username: username, Pool: userPool });
            cognitoUser.confirmRegistration(code, true, function(err, result) {
                if (err) {
                    showNotification(err.message || JSON.stringify(err), 'error');
                    return;
                }
                showNotification('Account confirmed! You can now log in.', 'success');
                hideConfirmPage();
                showAuthPage();
            });
}

function showForgotPassword() {
    const email = document.getElementById('email').value;
    if (!email) {
        showNotification('Please enter your email to reset password.', 'error');
        return;
    }
    const cognitoUser = new AmazonCognitoIdentity.CognitoUser({ Username: email, Pool: userPool });
    cognitoUser.forgotPassword({
        onSuccess: function() {
            showNotification('Password reset code sent to your email.', 'success');
        },
        onFailure: function(err) {
            showNotification('Forgot password error: ' + err.message, 'error');
        }
    });
}

function ensureAwsCredentials(successCallback, errorCallback) {
    if (!currentUser || !currentUser.idToken) {
        if (errorCallback) errorCallback(new Error('No user session'));
                return;
            }
    AWS.config.region = S3_REGION;
    const logins = {};
    logins[`cognito-idp.${S3_REGION}.amazonaws.com/${poolData.UserPoolId}`] = currentUser.idToken;
    AWS.config.credentials = new AWS.CognitoIdentityCredentials({
        IdentityPoolId: IDENTITY_POOL_ID,
        Logins: logins
    });
    AWS.config.credentials.get(function(err) {
                if (err) {
            if (errorCallback) errorCallback(err);
                    return;
                }
        initializeAWSServices();
        if (successCallback) successCallback();
    });
}

function initializeAWSServices() {
    s3Client = new AWS.S3({ region: S3_REGION, credentials: AWS.config.credentials });
    dynamoDBClient = new AWS.DynamoDB.DocumentClient({ region: S3_REGION, credentials: AWS.config.credentials });
}

// --- DynamoDB File Functions ---
function saveFileToDynamoDB(fileData) {
    const params = { TableName: DYNAMODB_TABLE_FILES, Item: fileData };
    return dynamoDBClient.put(params).promise();
}
function loadFilesFromDynamoDB() {
    const params = {
        TableName: DYNAMODB_TABLE_FILES,
        FilterExpression: 'userId = :userId',
        ExpressionAttributeValues: { ':userId': currentUser.username }
    };
    return dynamoDBClient.scan(params).promise().then(result => {
        files = result.Items || [];
        return files;
    });
}
function deleteFileFromDynamoDB(fileId) {
    const params = { TableName: DYNAMODB_TABLE_FILES, Key: { fileId: fileId } };
    return dynamoDBClient.delete(params).promise();
}

// --- DynamoDB Share Functions ---
function saveShareToDynamoDB(shareData) {
    const params = { TableName: DYNAMODB_TABLE_SHARES, Item: shareData };
    return dynamoDBClient.put(params).promise();
}
function loadSharesFromDynamoDB() {
    const params = {
        TableName: DYNAMODB_TABLE_SHARES,
        FilterExpression: 'sharedWith = :sharedWith',
        ExpressionAttributeValues: { ':sharedWith': currentUser.email }
    };
    return dynamoDBClient.scan(params).promise().then(result => {
        sharedFiles = result.Items || [];
        return sharedFiles;
    });
}

// --- File Upload ---
function uploadFiles() {
    const fileInput = document.getElementById('fileInput');
    if (!fileInput || !fileInput.files.length) {
        showNotification('Please select files to upload', 'error');
        return;
    }
    if (!currentUser) {
        showNotification('Please login first', 'error');
        return;
    }
    if (!s3Client) {
        showNotification('AWS services not ready. Please try again.', 'error');
        return;
    }
    let uploadedCount = 0, failedCount = 0, totalFiles = fileInput.files.length;
    // Use Cognito username (currentUser.name) for S3 folder
    const userFolder = currentUser.name || currentUser.username;
    Array.from(fileInput.files).forEach((file, index) => {
        const timestamp = Date.now();
        const randomId = Math.random();
        const s3Key = `user_upload/${userFolder}/${timestamp}_${file.name}`;
        const params = {
            Bucket: S3_BUCKET,
            Key: s3Key,
            Body: file,
            ContentType: file.type,
            Metadata: {
                'original-name': file.name,
                'uploaded-by': userFolder,
                'upload-date': new Date().toISOString()
            }
        };
        s3Client.upload(params, function(err, data) {
            if (err) {
                failedCount++;
                showNotification(`Failed to upload ${file.name}: ${err.message}`, 'error');
            } else {
                uploadedCount++;
                const fileData = {
                    fileId: `${timestamp}_${randomId}`,
                    fileName: file.name,
                    fileSize: file.size,
                    fileType: file.type,
                    userId: userFolder,
                    uploadDate: new Date().toISOString(),
                    s3Key: data.Key,
                    s3Location: data.Location,
                    lastModified: new Date().toISOString()
                };
                saveFileToDynamoDB(fileData)
                    .then(() => {
                        showNotification(`Successfully uploaded ${file.name}`, 'success');
    loadMyFiles();
                    })
                    .catch(err => {
                        showNotification(`File uploaded but metadata save failed: ${err.message}`, 'error');
                    });
            }
            if (uploadedCount + failedCount === totalFiles) {
                if (uploadedCount > 0) showNotification(`Upload complete! ${uploadedCount} files uploaded successfully.`, 'success');
                if (failedCount > 0) showNotification(`${failedCount} files failed to upload.`, 'error');
                fileInput.value = '';
                loadMyFiles();
            }
        });
    });
}

// --- File Management ---
function loadMyFiles() {
    loadFilesFromDynamoDB()
        .then(() => displayFiles())
        .catch(err => showNotification('Error loading files: ' + err.message, 'error'));
}
function displayFiles() {
    const tbody = document.getElementById('myFilesList');
    if (!tbody) return;
    tbody.innerHTML = '';
    files.forEach(file => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${file.fileName}</td>
            <td>${new Date(file.uploadDate).toLocaleDateString()}</td>
            <td>${formatFileSize(file.fileSize)}</td>
            <td><span class="status-badge encrypted">Encrypted</span></td>
            <td>
                <button class="btn-download" onclick="downloadFile('${file.fileId}')">Download</button>
                <button class="btn-share" onclick="shareFileModal('${file.fileId}')">Share</button>
                <button class="btn-delete" onclick="deleteFile('${file.fileId}')">Delete</button>
            </td>
        `;
        tbody.appendChild(row);
    });
}
function downloadFile(fileId) {
    const file = files.find(f => f.fileId === fileId);
    if (!file) {
        showNotification('File not found', 'error');
        return;
    }
    const params = { Bucket: S3_BUCKET, Key: file.s3Key, Expires: 3600 };
    s3Client.getSignedUrl('getObject', params, function(err, url) {
        if (err) {
            showNotification('Error generating download link: ' + err.message, 'error');
        } else {
            const link = document.createElement('a');
            link.href = url;
            link.download = file.fileName;
            link.target = '_blank';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            showNotification('Download started', 'success');
        }
    });
}
function deleteFile(fileId) {
    const file = files.find(f => f.fileId === fileId);
    if (!file) {
        showNotification('File not found', 'error');
                    return;
                }
    const s3Params = { Bucket: S3_BUCKET, Key: file.s3Key };
    s3Client.deleteObject(s3Params, function(err, data) {
        if (err) {
            showNotification('Error deleting file from S3: ' + err.message, 'error');
        } else {
            deleteFileFromDynamoDB(fileId)
                .then(() => {
                    showNotification('File deleted successfully', 'success');
                    loadMyFiles();
                })
                .catch(err => showNotification('Error deleting file metadata: ' + err.message, 'error'));
        }
    });
}

// --- Share Modal Logic ---
function shareFileModal(fileId) {
    const file = files.find(f => f.fileId === fileId);
    if (!file) {
        showNotification('File not found', 'error');
        return;
    }
    document.getElementById('shareFileName').textContent = file.fileName;
        document.getElementById('shareModal').style.display = 'flex';
        window.currentShareFile = file;
    }
function closeShareModal() {
    document.getElementById('shareModal').style.display = 'none';
    document.getElementById('shareEmail').value = '';
}
function shareFile() {
    const email = document.getElementById('shareEmail').value;
    const permission = document.getElementById('sharePermission').value;
    if (!email) {
        showNotification('Please enter an email address to share with.', 'error');
        return;
    }
    const file = window.currentShareFile;
    if (!file) {
        showNotification('No file selected to share.', 'error');
        return;
    }
    const shareData = {
        shareId: `${file.fileId}_${email}`,
        fileId: file.fileId,
        sharedBy: currentUser.email,
        sharedWith: email,
        shareDate: new Date().toISOString(),
        permission: permission,
        fileName: file.fileName,
        fileSize: file.fileSize,
        s3Key: file.s3Key,
        s3Location: file.s3Location,
        fileType: file.fileType || 'unknown'
    };
    saveShareToDynamoDB(shareData)
        .then(() => {
            showNotification(`File shared with ${email} (${permission})`, 'success');
    closeShareModal();
        })
        .catch(err => showNotification('Error sharing file: ' + (err.message || err), 'error'));
}

// --- UI Navigation & Utility ---
function showApp() {
    document.getElementById('authPage').style.display = 'none';
    document.getElementById('app').style.display = 'block';
    document.getElementById('userName').textContent = currentUser.name || currentUser.email;
    loadFilesFromDynamoDB().then(() => {}).catch(() => {});
    showDashboard();
}
function showDashboard() {
    hideAllPages();
    document.getElementById('dashboard').style.display = 'block';
}
function showUpload() {
    hideAllPages();
    document.getElementById('uploadPage').style.display = 'block';
}
function showMyFiles() {
    hideAllPages();
    document.getElementById('myFilesPage').style.display = 'block';
        loadMyFiles();
}
function showShared() {
    hideAllPages();
    document.getElementById('sharedPage').style.display = 'block';
    loadSharesFromDynamoDB().then(() => {}).catch(() => {});
}
function hideAllPages() {
    const pages = document.querySelectorAll('.page');
    pages.forEach(page => page.style.display = 'none');
}
function showNotification(message, type = 'info') {
    const notifications = document.getElementById('notifications');
    if (!notifications) return;
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notifications.appendChild(notification);
    setTimeout(() => { notification.remove(); }, 5000);
}
function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
function browseFiles() {
    document.getElementById('fileInput').click();
}
function logout() {
    currentUser = null;
    localStorage.removeItem('currentUser');
    showAuthPage();
    showNotification('Logged out successfully', 'info');
}
function showAuthPage() {
    document.getElementById('app').style.display = 'none';
    document.getElementById('authPage').style.display = 'block';
}
function hideConfirmPage() {
    document.getElementById('confirmPage').style.display = 'none';
}
function toggleAuth() {
    const title = document.getElementById('authTitle');
    const button = document.getElementById('authButton');
    const toggle = document.getElementById('authToggle');
    const usernameGroup = document.getElementById('usernameGroup');
    const nameGroup = document.getElementById('nameGroup');
    if (title.textContent === 'Login') {
        title.textContent = 'Register';
        button.textContent = 'Register';
        toggle.innerHTML = 'Already have an account? <a href="#" onclick="toggleAuth()">Login</a>';
        usernameGroup.style.display = 'block';
        nameGroup.style.display = 'block';
    } else {
        title.textContent = 'Login';
        button.textContent = 'Login';
        toggle.innerHTML = 'Don\'t have an account? <a href="#" onclick="toggleAuth()">Register</a>';
        usernameGroup.style.display = 'none';
        nameGroup.style.display = 'none';
    }
}
function handleAuthButtonClick() {
    handleAuth();
}
function handleAuth() {
    const isLoginMode = document.getElementById('authTitle').textContent === 'Login';
    if (isLoginMode) {
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        login(email, password);
    } else {
        const username = document.getElementById('username').value;
        const name = document.getElementById('name').value;
        const email = document.getElementById('email').value;
        const password = document.getElementById('password').value;
        register(username, name, email, password);
    }
}
function checkAuth() {
    const savedUser = localStorage.getItem('currentUser');
    if (savedUser) {
        try {
            currentUser = JSON.parse(savedUser);
            const tokenAge = Date.now() - (currentUser.tokenTimestamp || 0);
            const oneHour = 60 * 60 * 1000;
            if (tokenAge > oneHour) {
                localStorage.removeItem('currentUser');
                currentUser = null;
                showAuthPage();
                showNotification('Session expired. Please login again.', 'info');
                return;
            }
            ensureAwsCredentials(function () {
                showApp();
            }, function(err) {
                if (err.message && err.message.includes('Token expired')) {
                    localStorage.removeItem('currentUser');
                    currentUser = null;
                    showAuthPage();
                    showNotification('Session expired. Please login again.', 'info');
                }
            });
        } catch (error) {
            localStorage.removeItem('currentUser');
            showAuthPage();
        }
    } else {
        showAuthPage();
    }
}

// --- Initialization ---
document.addEventListener('DOMContentLoaded', function() {
    checkAuth();
    setupEventListeners();
    setupConfirmListeners();
});
function setupEventListeners() {
    const authButton = document.getElementById('authButton');
    if (authButton) {
        authButton.addEventListener('click', handleAuthButtonClick);
    }
    const authForm = document.getElementById('authForm');
    if (authForm) {
        authForm.addEventListener('submit', function(event) {
            event.preventDefault();
            handleAuthButtonClick();
        });
    }
    const fileInput = document.getElementById('fileInput');
    if (fileInput) {
        fileInput.addEventListener('change', function(e) {
            // Optionally preview files
        });
    }
    const uploadArea = document.getElementById('uploadArea');
    if (uploadArea) {
        uploadArea.addEventListener('dragover', function(e) {
            e.preventDefault();
            uploadArea.classList.add('dragover');
        });
        uploadArea.addEventListener('dragleave', function() {
            uploadArea.classList.remove('dragover');
        });
        uploadArea.addEventListener('drop', function(e) {
            e.preventDefault();
            uploadArea.classList.remove('dragover');
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                document.getElementById('fileInput').files = files;
            }
        });
    }
}
function setupConfirmListeners() {
    const confirmForm = document.getElementById('confirmForm');
    if (confirmForm) {
        confirmForm.addEventListener('submit', function(event) {
            event.preventDefault();
            confirmRegistration();
        });
    }
    const resendButton = document.getElementById('resendButton');
    if (resendButton) {
        resendButton.addEventListener('click', function() {
            const username = document.getElementById('confirmUsername').value.trim();
            if (!username) {
                showNotification('Please enter your username to resend the code.', 'error');
                return;
            }
            const cognitoUser = new AmazonCognitoIdentity.CognitoUser({ Username: username, Pool: userPool });
            cognitoUser.resendConfirmationCode(function(err, result) {
                if (err) {
                    showNotification(err.message || JSON.stringify(err), 'error');
                    return;
                }
                showNotification('Verification code resent! Please check your email.', 'success');
            });
        });
    }
}
// --- End of script.js ---
