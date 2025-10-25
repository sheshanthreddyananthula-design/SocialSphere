// server.js - Main Backend Server for SocialSphere
const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const compression = require('compression');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;

// Import routes
const authRoutes = require('./routes/auth');
const messageRoutes = require('./routes/messages');
const channelRoutes = require('./routes/channels');
const eventRoutes = require('./routes/events');
const aiRoutes = require('./routes/ai');
const userRoutes = require('./routes/users');

// Import middleware
const authMiddleware = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');

// Import database
const db = require('./database/db');

// Initialize Express app
const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
    cors: {
        origin: process.env.CLIENT_URL || 'http://localhost:3000',
        methods: ['GET', 'POST'],
        credentials: true
    }
});

// Environment configuration
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Middleware
app.use(helmet()); // Security headers
app.use(cors({
    origin: process.env.CLIENT_URL || 'http://localhost:3000',
    credentials: true
}));
app.use(compression()); // Gzip compression
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('combined')); // Logging

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100, // limit each IP to 100 requests per windowMs
    message: 'Too many requests from this IP, please try again later.'
});
app.use('/api/', limiter);

// File upload configuration
const storage = multer.diskStorage({
    destination: async (req, file, cb) => {
        const uploadDir = './uploads';
        await fs.mkdir(uploadDir, { recursive: true });
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({
    storage: storage,
    limits: {
        fileSize: 50 * 1024 * 1024 // 50MB limit
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx|xls|xlsx|mp4|mov|avi|mp3|wav/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);

        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only images, documents, videos, and audio files are allowed.'));
        }
    }
});

// Static files
app.use('/uploads', express.static('uploads'));
app.use(express.static('public'));

// Health check endpoint
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
    });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/messages', authMiddleware, messageRoutes);
app.use('/api/channels', authMiddleware, channelRoutes);
app.use('/api/events', authMiddleware, eventRoutes);
app.use('/api/ai', authMiddleware, aiRoutes);
app.use('/api/users', authMiddleware, userRoutes);

// File upload endpoint
app.post('/api/upload', authMiddleware, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        res.json({
            success: true,
            file: {
                filename: req.file.filename,
                originalname: req.file.originalname,
                mimetype: req.file.mimetype,
                size: req.file.size,
                url: `/uploads/${req.file.filename}`
            }
        });
    } catch (error) {
        res.status(500).json({ error: 'File upload failed', details: error.message });
    }
});

// Socket.IO real-time messaging
io.on('connection', (socket) => {
    console.log('New client connected:', socket.id);

    // User authentication for socket
    socket.on('authenticate', (token) => {
        try {
            const decoded = jwt.verify(token, JWT_SECRET);
            socket.userId = decoded.userId;
            socket.join(`user_${decoded.userId}`);
            
            // Broadcast user online status
            io.emit('user_status', {
                userId: decoded.userId,
                status: 'online',
                timestamp: new Date()
            });
        } catch (error) {
            socket.emit('auth_error', { message: 'Authentication failed' });
        }
    });

    // Join chat room
    socket.on('join_chat', (chatId) => {
        socket.join(`chat_${chatId}`);
        console.log(`User ${socket.userId} joined chat ${chatId}`);
    });

    // Leave chat room
    socket.on('leave_chat', (chatId) => {
        socket.leave(`chat_${chatId}`);
        console.log(`User ${socket.userId} left chat ${chatId}`);
    });

    // Send message
    socket.on('send_message', async (data) => {
        try {
            const { chatId, content, type, attachments } = data;
            
            // Save message to database
            const message = await db.createMessage({
                chatId,
                senderId: socket.userId,
                content,
                type: type || 'text',
                attachments: attachments || [],
                timestamp: new Date()
            });

            // Broadcast to chat room
            io.to(`chat_${chatId}`).emit('new_message', message);
        } catch (error) {
            socket.emit('message_error', { message: 'Failed to send message' });
        }
    });

    // Typing indicator
    socket.on('typing_start', (chatId) => {
        socket.to(`chat_${chatId}`).emit('user_typing', {
            userId: socket.userId,
            chatId,
            typing: true
        });
    });

    socket.on('typing_stop', (chatId) => {
        socket.to(`chat_${chatId}`).emit('user_typing', {
            userId: socket.userId,
            chatId,
            typing: false
        });
    });

    // Message reactions
    socket.on('add_reaction', async (data) => {
        try {
            const { messageId, emoji } = data;
            const reaction = await db.addReaction(messageId, socket.userId, emoji);
            io.to(`chat_${data.chatId}`).emit('reaction_added', reaction);
        } catch (error) {
            socket.emit('reaction_error', { message: 'Failed to add reaction' });
        }
    });

    // Video call signaling
    socket.on('call_user', (data) => {
        io.to(`user_${data.to}`).emit('incoming_call', {
            from: socket.userId,
            signal: data.signal,
            callType: data.callType // 'voice' or 'video'
        });
    });

    socket.on('answer_call', (data) => {
        io.to(`user_${data.to}`).emit('call_accepted', {
            signal: data.signal
        });
    });

    socket.on('end_call', (data) => {
        io.to(`user_${data.to}`).emit('call_ended');
    });

    // Group call management
    socket.on('join_group_call', (callId) => {
        socket.join(`call_${callId}`);
        socket.to(`call_${callId}`).emit('user_joined_call', {
            userId: socket.userId,
            socketId: socket.id
        });
    });

    socket.on('leave_group_call', (callId) => {
        socket.to(`call_${callId}`).emit('user_left_call', {
            userId: socket.userId,
            socketId: socket.id
        });
        socket.leave(`call_${callId}`);
    });

    // WebRTC signaling for group calls
    socket.on('webrtc_offer', (data) => {
        io.to(data.to).emit('webrtc_offer', {
            from: socket.id,
            offer: data.offer
        });
    });

    socket.on('webrtc_answer', (data) => {
        io.to(data.to).emit('webrtc_answer', {
            from: socket.id,
            answer: data.answer
        });
    });

    socket.on('webrtc_ice_candidate', (data) => {
        io.to(data.to).emit('webrtc_ice_candidate', {
            from: socket.id,
            candidate: data.candidate
        });
    });

    // Disconnect handler
    socket.on('disconnect', () => {
        console.log('Client disconnected:', socket.id);
        if (socket.userId) {
            io.emit('user_status', {
                userId: socket.userId,
                status: 'offline',
                timestamp: new Date()
            });
        }
    });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: 'The requested resource does not exist'
    });
});

// Start server
server.listen(PORT, () => {
    console.log(`✅ SocialSphere server running on port ${PORT}`);
    console.log(`📡 WebSocket server ready`);
    console.log(`🔒 Environment: ${process.env.NODE_ENV || 'development'}`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM signal received: closing HTTP server');
    server.close(() => {
        console.log('HTTP server closed');
        db.close();
        process.exit(0);
    });
});

module.exports = { app, server, io };
