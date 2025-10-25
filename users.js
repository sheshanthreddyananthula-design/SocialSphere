// routes/users.js - User Management Routes
const express = require('express');
const router = express.Router();
const { body, query, validationResult } = require('express-validator');
const db = require('../database/db');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');

// Get current user profile
router.get('/me', async (req, res) => {
    try {
        const user = await db.getUserById(req.userId);
        
        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            success: true,
            user
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch profile',
            message: error.message
        });
    }
});

// Update user profile
router.put('/me', [
    body('fullName').optional().isString().trim(),
    body('bio').optional().isString().trim(),
    body('phoneNumber').optional().isMobilePhone(),
    body('preferences').optional().isObject()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const user = await db.models.User.findByPk(req.userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        const allowedUpdates = ['fullName', 'bio', 'phoneNumber', 'preferences', 'avatar'];
        const updates = {};

        Object.keys(req.body).forEach(key => {
            if (allowedUpdates.includes(key)) {
                updates[key] = req.body[key];
            }
        });

        await user.update(updates);

        const updatedUser = user.toJSON();
        delete updatedUser.password;

        res.json({
            success: true,
            user: updatedUser
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to update profile',
            message: error.message
        });
    }
});

// Change password
router.put('/me/password', [
    body('currentPassword').notEmpty(),
    body('newPassword').isLength({ min: 8 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { currentPassword, newPassword } = req.body;

        const user = await db.models.User.findByPk(req.userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Verify current password
        const isPasswordValid = await bcrypt.compare(currentPassword, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({
                error: 'Invalid current password'
            });
        }

        // Hash new password
        const hashedPassword = await bcrypt.hash(newPassword, 12);

        await user.update({ password: hashedPassword });

        res.json({
            success: true,
            message: 'Password changed successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to change password',
            message: error.message
        });
    }
});

// Search users
router.get('/search', [
    query('q').isString().notEmpty(),
    query('limit').optional().isInt({ min: 1, max: 50 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { q, limit = 20 } = req.query;

        const users = await db.models.User.findAll({
            where: {
                [Op.or]: [
                    { username: { [Op.iLike]: `%${q}%` } },
                    { fullName: { [Op.iLike]: `%${q}%` } },
                    { email: { [Op.iLike]: `%${q}%` } }
                ],
                isActive: true
            },
            attributes: ['id', 'username', 'fullName', 'avatar', 'bio'],
            limit: parseInt(limit)
        });

        res.json({
            success: true,
            users,
            total: users.length
        });
    } catch (error) {
        res.status(500).json({
            error: 'Search failed',
            message: error.message
        });
    }
});

// Get user by ID
router.get('/:userId', async (req, res) => {
    try {
        const user = await db.models.User.findByPk(req.params.userId, {
            attributes: ['id', 'username', 'fullName', 'avatar', 'bio', 'status', 'lastSeen']
        });

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        res.json({
            success: true,
            user
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch user',
            message: error.message
        });
    }
});

// Update user status
router.put('/me/status', [
    body('status').isIn(['online', 'offline', 'away', 'busy'])
], async (req, res) => {
    try {
        const { status } = req.body;

        await db.models.User.update(
            { status, lastSeen: new Date() },
            { where: { id: req.userId } }
        );

        res.json({
            success: true,
            status
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to update status',
            message: error.message
        });
    }
});

// Block user
router.post('/block/:userId', async (req, res) => {
    try {
        const { userId } = req.params;

        // In a real app, store this in a BlockedUsers table
        // For now, just return success
        res.json({
            success: true,
            message: 'User blocked successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to block user',
            message: error.message
        });
    }
});

// Unblock user
router.delete('/block/:userId', async (req, res) => {
    try {
        const { userId } = req.params;

        res.json({
            success: true,
            message: 'User unblocked successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to unblock user',
            message: error.message
        });
    }
});

// Get user contacts
router.get('/me/contacts', async (req, res) => {
    try {
        // In a real app, fetch from Contacts table
        // For now, return empty array
        res.json({
            success: true,
            contacts: []
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch contacts',
            message: error.message
        });
    }
});

// Delete account
router.delete('/me', [
    body('password').notEmpty(),
    body('confirmation').equals('DELETE_MY_ACCOUNT')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { password } = req.body;

        const user = await db.models.User.findByPk(req.userId);

        if (!user) {
            return res.status(404).json({ error: 'User not found' });
        }

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, user.password);

        if (!isPasswordValid) {
            return res.status(401).json({
                error: 'Invalid password'
            });
        }

        // Soft delete - set isActive to false
        await user.update({ isActive: false, status: 'offline' });

        // In production, implement proper data deletion according to GDPR
        // This might include:
        // - Anonymizing user data
        // - Deleting messages
        // - Removing from all chats
        // - Deleting uploaded files

        res.json({
            success: true,
            message: 'Account deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to delete account',
            message: error.message
        });
    }
});

module.exports = router;
