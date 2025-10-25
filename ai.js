// routes/ai.js - AI-Powered Features Routes
const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const axios = require('axios');

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-4';

// OpenAI helper function
async function callOpenAI(messages, options = {}) {
    try {
        const response = await axios.post(
            'https://api.openai.com/v1/chat/completions',
            {
                model: options.model || OPENAI_MODEL,
                messages,
                temperature: options.temperature || 0.7,
                max_tokens: options.max_tokens || 1000
            },
            {
                headers: {
                    'Authorization': `Bearer ${OPENAI_API_KEY}`,
                    'Content-Type': 'application/json'
                }
            }
        );

        return response.data.choices[0].message.content;
    } catch (error) {
        console.error('OpenAI API Error:', error.response?.data || error.message);
        throw new Error('AI service unavailable');
    }
}

// Generate event décor ideas
router.post('/decor-ideas', [
    body('theme').isString().notEmpty(),
    body('guests').optional().isInt({ min: 1 }),
    body('budget').optional().isNumeric(),
    body('preferences').optional().isArray()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { theme, guests, budget, preferences = [] } = req.body;

        const prompt = `Generate creative décor ideas for a ${theme} themed event with ${guests || 'many'} guests and a budget of ${budget ? `$${budget}` : 'moderate'}. 
        ${preferences.length > 0 ? `Preferences: ${preferences.join(', ')}.` : ''}
        
        Provide:
        1. Color scheme
        2. Main décor elements (5-7 items)
        3. DIY ideas
        4. Where to purchase materials
        5. Estimated costs
        
        Format as JSON with sections: colorScheme, decorElements, diyIdeas, purchaseLocations, estimatedCost`;

        const result = await callOpenAI([
            { role: 'system', content: 'You are an expert event planner and interior designer.' },
            { role: 'user', content: prompt }
        ]);

        res.json({
            success: true,
            decorIdeas: result,
            theme,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to generate décor ideas',
            message: error.message
        });
    }
});

// Generate event invitation
router.post('/generate-invitation', [
    body('eventName').isString().notEmpty(),
    body('eventDate').isString().notEmpty(),
    body('location').optional().isString(),
    body('theme').optional().isString(),
    body('style').optional().isIn(['formal', 'casual', 'fun', 'elegant'])
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { eventName, eventDate, location, theme, style = 'casual' } = req.body;

        const prompt = `Create an invitation text for a ${theme || ''} ${style} event:
        Event: ${eventName}
        Date: ${eventDate}
        Location: ${location || 'TBD'}
        
        Write a warm, engaging invitation (3-4 sentences) that includes:
        - Exciting opening
        - Event details
        - RSVP call-to-action
        
        Also suggest:
        - Color scheme for invitation design
        - Font style recommendations
        - Any visual elements
        
        Format as JSON with: invitationText, colorScheme, fontStyle, visualElements`;

        const result = await callOpenAI([
            { role: 'system', content: 'You are a professional copywriter specializing in event invitations.' },
            { role: 'user', content: prompt }
        ]);

        res.json({
            success: true,
            invitation: result,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to generate invitation',
            message: error.message
        });
    }
});

// Generate menu suggestions
router.post('/menu-planner', [
    body('guests').isInt({ min: 1 }),
    body('eventType').isString().notEmpty(),
    body('dietaryRestrictions').optional().isArray(),
    body('budget').optional().isString(),
    body('cuisine').optional().isString()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { guests, eventType, dietaryRestrictions = [], budget = 'moderate', cuisine } = req.body;

        const prompt = `Create a comprehensive menu plan for:
        Event Type: ${eventType}
        Number of Guests: ${guests}
        Budget: ${budget}
        ${cuisine ? `Cuisine: ${cuisine}` : ''}
        ${dietaryRestrictions.length > 0 ? `Dietary Restrictions: ${dietaryRestrictions.join(', ')}` : 'No dietary restrictions'}
        
        Provide:
        1. Appetizers (3-4 options)
        2. Main courses (2-3 options)
        3. Side dishes (3-4 options)
        4. Desserts (2-3 options)
        5. Beverages
        6. Estimated cost per person
        7. Preparation tips
        
        Format as JSON with categories: appetizers, mainCourses, sides, desserts, beverages, costPerPerson, preparationTips`;

        const result = await callOpenAI([
            { role: 'system', content: 'You are a professional chef and menu planner.' },
            { role: 'user', content: prompt }
        ], { max_tokens: 1500 });

        res.json({
            success: true,
            menu: result,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to generate menu',
            message: error.message
        });
    }
});

// Generate meeting summary
router.post('/summarize-meeting', [
    body('transcript').isString().notEmpty(),
    body('participants').optional().isArray()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { transcript, participants = [] } = req.body;

        const prompt = `Summarize this meeting transcript:
        
        ${transcript}
        
        Provide:
        1. Brief overview (2-3 sentences)
        2. Key points discussed (bullet points)
        3. Action items with responsible persons
        4. Decisions made
        5. Next steps
        
        Format as JSON with: overview, keyPoints, actionItems, decisions, nextSteps`;

        const result = await callOpenAI([
            { role: 'system', content: 'You are an executive assistant skilled at summarizing meetings.' },
            { role: 'user', content: prompt }
        ], { max_tokens: 1000 });

        res.json({
            success: true,
            summary: result,
            participants,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to summarize meeting',
            message: error.message
        });
    }
});

// Smart task creation from natural language
router.post('/create-tasks', [
    body('description').isString().notEmpty(),
    body('context').optional().isString()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { description, context } = req.body;

        const prompt = `Convert this request into actionable tasks:
        
        "${description}"
        ${context ? `Context: ${context}` : ''}
        
        Break down into specific tasks with:
        - Task title
        - Description
        - Priority (high/medium/low)
        - Estimated time
        - Suggested deadline
        - Dependencies (if any)
        
        Format as JSON array of tasks`;

        const result = await callOpenAI([
            { role: 'system', content: 'You are a project manager skilled at breaking down requests into actionable tasks.' },
            { role: 'user', content: prompt }
        ]);

        res.json({
            success: true,
            tasks: result,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to create tasks',
            message: error.message
        });
    }
});

// Generate event checklist
router.post('/event-checklist', [
    body('eventType').isString().notEmpty(),
    body('eventDate').isString().notEmpty(),
    body('guests').isInt({ min: 1 })
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { eventType, eventDate, guests } = req.body;

        const prompt = `Create a comprehensive planning checklist for:
        Event Type: ${eventType}
        Event Date: ${eventDate}
        Number of Guests: ${guests}
        
        Organize tasks by timeline:
        1. 6+ weeks before
        2. 4-6 weeks before
        3. 2-4 weeks before
        4. 1-2 weeks before
        5. Day before
        6. Day of event
        7. After event
        
        For each task include: description, priority, estimated time
        
        Format as JSON with timeline categories`;

        const result = await callOpenAI([
            { role: 'system', content: 'You are an experienced event planner.' },
            { role: 'user', content: prompt }
        ], { max_tokens: 1500 });

        res.json({
            success: true,
            checklist: result,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to generate checklist',
            message: error.message
        });
    }
});

// General AI assistant
router.post('/ask', [
    body('question').isString().notEmpty(),
    body('context').optional().isObject()
], async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json({ errors: errors.array() });
        }

        const { question, context } = req.body;

        const systemMessage = `You are a helpful AI assistant for SocialSphere, a chat and event collaboration platform. 
        Help users with:
        - Event planning advice
        - Team collaboration tips
        - Communication best practices
        - Event management strategies
        
        Provide practical, actionable advice.`;

        const result = await callOpenAI([
            { role: 'system', content: systemMessage },
            { role: 'user', content: context ? `Context: ${JSON.stringify(context)}\n\nQuestion: ${question}` : question }
        ]);

        res.json({
            success: true,
            answer: result,
            generated: new Date()
        });
    } catch (error) {
        res.status(500).json({
            error: 'Failed to get AI response',
            message: error.message
        });
    }
});

module.exports = router;
