# ChatApp API

ChatApp API is a backend service for a real-time chat application. It provides REST APIs for authentication, user profile management, groups, friend/request workflows, conversations, and messages, while also supporting real-time communication using Socket.IO.

This project is designed to handle the core backend requirements of a modern chat platform, combining standard HTTP APIs with live event-based messaging.

## Features

- User registration and authentication
- Password recovery and credential management
- Profile update functionality
- Friend/request system
- Group creation and member administration
- Conversation management
- Message sending and retrieval
- Read receipt support
- Real-time communication with Socket.IO

## Tech Stack

- Node.js
- Express.js
- MongoDB
- Socket.IO
- JWT Authentication
- Postman for API testing

## Architecture Overview

This backend uses two communication patterns:

### REST API

Used for:

- authentication
- profile management
- group management
- request/friend workflows
- message history retrieval
- conversation retrieval

### Socket.IO

Used for:

- real-time message delivery
- instant chat updates
- live communication between connected users
- event-based chat interactions

This combination ensures that the application supports both reliable data operations over HTTP and real-time user interaction over WebSockets.

## Project Modules

### Authentication

Handles user identity and account-related operations.

Endpoints:

- Register user
- Login user
- Forgot password
- Resend OTP
- Request email change
- Update profile
- Update password
- Change password
- Logout
- Refresh token

### Group

Handles group creation and administration.

Endpoints:

- Create group
- Add members
- Remove member
- Update group
- Remove group image
- Get group details
- Promote member to admin

### Conversation

Handles conversation retrieval.

Endpoints:

- Get all conversations
- Get a single conversation

### Message

Handles chat message operations.

Endpoints:

- Send message
- Get messages
- Mark message as read
- Delete message

### Request

Handles user request and friendship workflows.

Endpoints:

- Send request
- Get requests
- Accept request
- Reject request
- Get friends

## Base URL

The Postman collection uses environment variables:

- `{{BASEURL}}`
- `{{PORT}}`

Example:

```env
BASEURL=http://localhost
PORT=3000

Example resolved base URL:

http://localhost:3000
API Versioning
All REST endpoints follow a versioned structure:

/api/v1/<module>/<action>
Examples:

/api/v1/auth/login
/api/v1/group/create-group
/api/v1/message/send-message
Postman Collection
You can test the API using the Postman collection:
chatApp

Collection folders:

auth
group
conversation
message
request
The collection helps with:

endpoint testing
development workflows
request validation
authentication flow testing
backend debugging
Endpoints Summary
Auth
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/forgot-password
POST /api/v1/auth/resend-otp
POST /api/v1/auth/request-email-change
PATCH /api/v1/auth/update-profile
PATCH /api/v1/auth/update-password
POST /api/v1/auth/change-password
POST /api/v1/auth/logout
POST /api/v1/auth/refresh
Group
POST /api/v1/group/create-group
POST /api/v1/group/add-members/:groupId
POST /api/v1/group/remove-member/:groupId/:memberId
PATCH /api/v1/group/update-group/:groupId
POST /api/v1/group/remove-image/:groupId
GET /api/v1/group/get-group/:groupId
POST /api/v1/group/promote-to-admin/:groupId/:memberId
Conversation
GET /api/v1/conversation/get-conversations
GET /api/v1/conversation/get-conversation/:conversationId
Message
POST /api/v1/message/send-message
GET /api/v1/message/get-messages/:conversationId
PATCH /api/v1/message/mark-as-read/:messageId
DELETE /api/v1/message/delete-message/:messageId
Request
POST /api/v1/request/send-request/:userId
GET /api/v1/request/get-requests
POST /api/v1/request/accept-request/:requestId
POST /api/v1/request/reject-request/:requestId
GET /api/v1/request/get-friends
Real-Time Communication with Socket.IO
Socket.IO is used to enable live chat features and instant updates between users.

Possible real-time features supported by this backend include:

sending messages instantly
receiving new messages without refreshing
online/offline user tracking
typing indicators
message delivery events
read receipts
Example Socket.IO use cases:

user connects to the server
user joins a conversation room
user sends a message event
recipient receives the message in real time
message read status is broadcast as an event
If your frontend connects using Socket.IO, make sure it points to the same backend origin or configured socket server URL.

Getting Started
Prerequisites
Make sure you have:

Node.js installed
MongoDB configured
environment variables set up
Postman for API testing
Installation
Clone the repository:
git clone <your-repository-url>cd <your-project-folder>
Install dependencies:
npm install
Create a .env file and configure the required variables:
PORT=3000MONGO_URI=your_mongodb_connection_stringJWT_SECRET=your_jwt_secretREFRESH_TOKEN_SECRET=your_refresh_token_secretCLIENT_URL=your_frontend_url
Start the development server:
npm run dev
Authentication
Protected routes generally require an access token.

Example header:

Authorization: Bearer <access_token>
Recommended flow:

Register a new user
Log in to receive authentication credentials
Use the access token for protected routes
Refresh the token when needed
Recommended Testing Flow
To test the backend smoothly, follow this order:

Register user
Login user
Test authenticated routes
Send or manage requests
Create group or fetch conversations
Send and retrieve messages
Validate real-time messaging using Socket.IO
Error Handling
The API should provide clear HTTP responses for common cases such as:

invalid input
unauthorized access
missing resources
invalid operations
internal server errors
Common status codes:

200 OK
201 Created
400 Bad Request
401 Unauthorized
404 Not Found
500 Internal Server Error
```
