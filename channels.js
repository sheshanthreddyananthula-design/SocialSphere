// routes/channels.js - Channel Management Routes
const express = require('express');
const router = express.Router();
const { body, query, validationResult } = require('express-validator');
const db = require('../database/db');

// Get all channels
router.get('/', async (req, res) => {
    try {
        const channels = await db.models.Channel.findAll({
            order: [['createdAt', 'DESC']]
        });

        res.json({
            success: true,
            channels
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch channels',
            message: error.message
        });
    }
});

// Get single channel
router.get('/:channelId', async (req, res) => {
    try {
        const channel = await db.models.Channel.findByPk(req.params.channelId);

        if (!channel) {
            return res.status(404).json({ error: 'Channel not found' });
        }

        res.json({
            success: true,
            channel
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch channel',
            message: error.message
        });
    }
});

// Create channel
router.post('/', [
    body('name').isString().trim().notEmpty(),
    body('description').optional().isString(),
    body('isPrivate').optional().isBoolean()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { name, description, isPrivate = false, settings } = req.body;

        const channel = await db.models.Channel.create({
            name,
            description,
            isPrivate,
            createdBy: req.userId,
            settings: settings || {}
        });

        res.status(201).json({
            success: true,
            channel
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to create channel',
            message: error.message
        });
    }
});

// Update channel
router.put('/:channelId', async (req, res) => {
    try {
        const channel = await db.models.Channel.findByPk(req.params.channelId);

        if (!channel) {
            return res.status(404).json({ error: 'Channel not found' });
        }

        if (channel.createdBy !== req.userId) {
            return res.status(403).json({ error: 'Not authorized to update this channel' });
        }

        const allowedUpdates = ['name', 'description', 'isPrivate', 'settings', 'avatar'];
        const updates = {};

        Object.keys(req.body).forEach(key => {
            if (allowedUpdates.includes(key)) {
                updates[key] = req.body[key];
            }
        });

        await channel.update(updates);

        res.json({
            success: true,
            channel
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to update channel',
            message: error.message
        });
    }
});

// Delete channel
router.delete('/:channelId', async (req, res) => {
    try {
        const channel = await db.models.Channel.findByPk(req.params.channelId);

        if (!channel) {
            return res.status(404).json({ error: 'Channel not found' });
        }

        if (channel.createdBy !== req.userId) {
            return res.status(403).json({ error: 'Not authorized to delete this channel' });
        }

        await channel.destroy();

        res.json({
            success: true,
            message: 'Channel deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to delete channel',
            message: error.message
        });
    }
});

module.exports = router;
