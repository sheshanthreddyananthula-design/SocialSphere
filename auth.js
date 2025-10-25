// middleware/auth.js - Authentication Middleware
const jwt = require('jsonwebtoken');
const db = require('../database/db');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

const authMiddleware = async (req, res, next) => {
    try {
        // Get token from header
        const authHeader = req.headers.authorization;
        
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'No token provided'
            });
        }

        const token = authHeader.split(' ')[1];

        // Verify token
        const decoded = jwt.verify(token, JWT_SECRET);

        // Check if session exists in cache
        const cachedSession = await db.getCachedUserSession(decoded.userId);
        
        if (!cachedSession || cachedSession.token !== token) {
            return res.status(401).json({
                error: 'Authentication failed',
                message: 'Invalid or expired session'
            });
        }

        // Get user from database
        const user = await db.getUserById(decoded.userId);

        if (!user || !user.isActive) {
            return res.status(401).json({
                error: 'Authentication failed',
                message: 'User not found or inactive'
            });
        }

        // Attach user to request
        req.user = user;
        req.userId = user.id;

        next();
    } catch (error) {
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                error: 'Authentication failed',
                message: 'Invalid token'
            });
        }
        
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                error: 'Authentication failed',
                message: 'Token expired'
            });
        }

        return res.status(500).json({
            error: 'Authentication error',
            message: error.message
        });
    }
};

module.exports = authMiddleware;
