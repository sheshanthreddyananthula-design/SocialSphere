// routes/messages.js - Message Management Routes
const express = require('express');
const router = express.Router();
const { body, query, validationResult } = require('express-validator');
const db = require('../database/db');
const { Op } = require('sequelize');

// Get messages for a chat
router.get('/', [
    query('chatId').isUUID().withMessage('Valid chat ID required'),
    query('limit').optional().isInt({ min: 1, max: 100 }).withMessage('Limit must be between 1 and 100'),
    query('offset').optional().isInt({ min: 0 }).withMessage('Offset must be positive'),
    query('before').optional().isISO8601().withMessage('Before must be valid ISO date')
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { chatId, limit = 50, offset = 0, before } = req.query;

        // Build query conditions
        const where = {
            chatId,
            isDeleted: false
        };

        if (before) {
            where.createdAt = { [Op.lt]: new Date(before) };
        }

        // Fetch messages
        const messages = await db.models.Message.findAll({
            where,
            limit: parseInt(limit),
            offset: parseInt(offset),
            order: [['createdAt', 'DESC']],
            include: [
                {
                    model: db.models.User,
                    attributes: ['id', 'username', 'fullName', 'avatar']
                },
                {
                    model: db.models.Reaction,
                    include: [{
                        model: db.models.User,
                        attributes: ['id', 'username']
                    }]
                }
            ]
        });

        res.json({
            success: true,
            messages: messages.reverse(),
            total: await db.models.Message.count({ where }),
            hasMore: messages.length === parseInt(limit)
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch messages',
            message: error.message
        });
    }
});

// Send a message
router.post('/', [
    body('chatId').isUUID().withMessage('Valid chat ID required'),
    body('content').optional().isString().trim(),
    body('type').optional().isIn(['text', 'image', 'video', 'audio', 'file', 'poll', 'location']),
    body('attachments').optional().isArray(),
    body('replyTo').optional().isUUID()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { chatId, content, type = 'text', attachments = [], replyTo } = req.body;

        // Create message
        const message = await db.models.Message.create({
            chatId,
            senderId: req.userId,
            content,
            type,
            attachments,
            replyTo
        });

        // Fetch complete message with relations
        const completeMessage = await db.models.Message.findByPk(message.id, {
            include: [{
                model: db.models.User,
                attributes: ['id', 'username', 'fullName', 'avatar']
            }]
        });

        res.status(201).json({
            success: true,
            message: completeMessage
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to send message',
            message: error.message
        });
    }
});

// Edit message
router.put('/:messageId', [
    body('content').isString().trim().notEmpty()
], async (req, res) => {
    try {
        const { messageId } = req.params;
        const { content } = req.body;

        const message = await db.models.Message.findByPk(messageId);

        if (!message) {
            return res.status(404).json({ error: 'Message not found' });
        }

        if (message.senderId !== req.userId) {
            return res.status(403).json({ error: 'Not authorized to edit this message' });
        }

        await message.update({
            content,
            isEdited: true
        });

        res.json({
            success: true,
            message
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to edit message',
            message: error.message
        });
    }
});

// Delete message
router.delete('/:messageId', async (req, res) => {
    try {
        const { messageId } = req.params;

        const message = await db.models.Message.findByPk(messageId);

        if (!message) {
            return res.status(404).json({ error: 'Message not found' });
        }

        if (message.senderId !== req.userId) {
            return res.status(403).json({ error: 'Not authorized to delete this message' });
        }

        await message.update({
            isDeleted: true,
            content: 'This message was deleted'
        });

        res.json({
            success: true,
            message: 'Message deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to delete message',
            message: error.message
        });
    }
});

// Add reaction to message
router.post('/:messageId/reactions', [
    body('emoji').isString().notEmpty()
], async (req, res) => {
    try {
        const { messageId } = req.params;
        const { emoji } = req.body;

        // Check if message exists
        const message = await db.models.Message.findByPk(messageId);
        if (!message) {
            return res.status(404).json({ error: 'Message not found' });
        }

        // Check if user already reacted with this emoji
        const existingReaction = await db.models.Reaction.findOne({
            where: {
                messageId,
                userId: req.userId,
                emoji
            }
        });

        if (existingReaction) {
            // Remove reaction if it exists
            await existingReaction.destroy();
            return res.json({
                success: true,
                action: 'removed',
                message: 'Reaction removed'
            });
        }

        // Add new reaction
        const reaction = await db.models.Reaction.create({
            messageId,
            userId: req.userId,
            emoji
        });

        res.json({
            success: true,
            action: 'added',
            reaction
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to add reaction',
            message: error.message
        });
    }
});

// Search messages
router.get('/search', [
    query('q').isString().notEmpty(),
    query('chatId').optional().isUUID(),
    query('limit').optional().isInt({ min: 1, max: 50 })
], async (req, res) => {
    try {
        const { q, chatId, limit = 20 } = req.query;

        const where = {
            content: {
                [Op.iLike]: `%${q}%`
            },
            isDeleted: false
        };

        if (chatId) {
            where.chatId = chatId;
        }

        const messages = await db.models.Message.findAll({
            where,
            limit: parseInt(limit),
            order: [['createdAt', 'DESC']],
            include: [{
                model: db.models.User,
                attributes: ['id', 'username', 'fullName', 'avatar']
            }]
        });

        res.json({
            success: true,
            results: messages,
            total: messages.length
        });
    } catch (error) {
        res.status(500).json({
            error: 'Search failed',
            message: error.message
        });
    }
});

module.exports = router;
