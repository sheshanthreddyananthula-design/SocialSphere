// routes/events.js - Event Management Routes
const express = require('express');
const router = express.Router();
const { body, query, validationResult } = require('express-validator');
const db = require('../database/db');
const { Op } = require('sequelize');

// Get all events for user
router.get('/', async (req, res) => {
    try {
        const events = await db.models.Event.findAll({
            include: [
                {
                    model: db.models.RSVP,
                    where: { userId: req.userId },
                    required: false
                }
            ],
            order: [['startDate', 'ASC']]
        });

        res.json({
            success: true,
            events
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch events',
            message: error.message
        });
    }
});

// Get single event
router.get('/:eventId', async (req, res) => {
    try {
        const event = await db.models.Event.findByPk(req.params.eventId, {
            include: [
                {
                    model: db.models.RSVP,
                    include: [{
                        model: db.models.User,
                        attributes: ['id', 'username', 'fullName', 'avatar']
                    }]
                }
            ]
        });

        if (!event) {
            return res.status(404).json({ error: 'Event not found' });
        }

        res.json({
            success: true,
            event
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch event',
            message: error.message
        });
    }
});

// Create event
router.post('/', [
    body('name').isString().trim().notEmpty(),
    body('description').optional().isString(),
    body('startDate').isISO8601(),
    body('endDate').optional().isISO8601(),
    body('location').optional().isObject(),
    body('budget').optional().isDecimal()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { name, description, startDate, endDate, location, budget, metadata } = req.body;

        const event = await db.models.Event.create({
            name,
            description,
            startDate,
            endDate,
            location: location || {},
            createdBy: req.userId,
            budget: budget || 0,
            status: 'planning',
            metadata: metadata || {}
        });

        // Automatically add creator as attending
        await db.models.RSVP.create({
            eventId: event.id,
            userId: req.userId,
            status: 'accepted'
        });

        res.status(201).json({
            success: true,
            event
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to create event',
            message: error.message
        });
    }
});

// Update event
router.put('/:eventId', async (req, res) => {
    try {
        const event = await db.models.Event.findByPk(req.params.eventId);

        if (!event) {
            return res.status(404).json({ error: 'Event not found' });
        }

        if (event.createdBy !== req.userId) {
            return res.status(403).json({ error: 'Not authorized to edit this event' });
        }

        const allowedUpdates = ['name', 'description', 'startDate', 'endDate', 'location', 'budget', 'status', 'metadata'];
        const updates = {};
        
        Object.keys(req.body).forEach(key => {
            if (allowedUpdates.includes(key)) {
                updates[key] = req.body[key];
            }
        });

        await event.update(updates);

        res.json({
            success: true,
            event
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to update event',
            message: error.message
        });
    }
});

// Delete event
router.delete('/:eventId', async (req, res) => {
    try {
        const event = await db.models.Event.findByPk(req.params.eventId);

        if (!event) {
            return res.status(404).json({ error: 'Event not found' });
        }

        if (event.createdBy !== req.userId) {
            return res.status(403).json({ error: 'Not authorized to delete this event' });
        }

        await event.destroy();

        res.json({
            success: true,
            message: 'Event deleted successfully'
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to delete event',
            message: error.message
        });
    }
});

// RSVP to event
router.post('/:eventId/rsvp', [
    body('status').isIn(['pending', 'accepted', 'declined', 'maybe']),
    body('plusOne').optional().isInt({ min: 0 }),
    body('notes').optional().isString()
], async (req, res) => {
    try {
        const { eventId } = req.params;
        const { status, plusOne = 0, notes } = req.body;

        // Check if event exists
        const event = await db.models.Event.findByPk(eventId);
        if (!event) {
            return res.status(404).json({ error: 'Event not found' });
        }

        // Check for existing RSVP
        const existingRSVP = await db.models.RSVP.findOne({
            where: {
                eventId,
                userId: req.userId
            }
        });

        if (existingRSVP) {
            await existingRSVP.update({ status, plusOne, notes });
            return res.json({
                success: true,
                rsvp: existingRSVP,
                message: 'RSVP updated successfully'
            });
        }

        // Create new RSVP
        const rsvp = await db.models.RSVP.create({
            eventId,
            userId: req.userId,
            status,
            plusOne,
            notes
        });

        res.status(201).json({
            success: true,
            rsvp
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to RSVP',
            message: error.message
        });
    }
});

// Get event statistics
router.get('/:eventId/stats', async (req, res) => {
    try {
        const { eventId } = req.params;

        const rsvps = await db.models.RSVP.findAll({
            where: { eventId }
        });

        const stats = {
            total: rsvps.length,
            accepted: rsvps.filter(r => r.status === 'accepted').length,
            declined: rsvps.filter(r => r.status === 'declined').length,
            maybe: rsvps.filter(r => r.status === 'maybe').length,
            pending: rsvps.filter(r => r.status === 'pending').length,
            totalGuests: rsvps.reduce((sum, r) => sum + (r.status === 'accepted' ? 1 + r.plusOne : 0), 0)
        };

        res.json({
            success: true,
            stats
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch statistics',
            message: error.message
        });
    }
});

// Get upcoming events
router.get('/upcoming', async (req, res) => {
    try {
        const events = await db.models.Event.findAll({
            where: {
                startDate: {
                    [Op.gte]: new Date()
                },
                status: {
                    [Op.in]: ['planning', 'confirmed']
                }
            },
            include: [{
                model: db.models.RSVP,
                where: { userId: req.userId },
                required: true
            }],
            order: [['startDate', 'ASC']],
            limit: 10
        });

        res.json({
            success: true,
            events
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to fetch upcoming events',
            message: error.message
        });
    }
});

module.exports = router;
