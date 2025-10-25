// database/db.js - Database Configuration and Connection
const { Sequelize, DataTypes } = require('sequelize');
const redis = require('redis');
require('dotenv').config();

// PostgreSQL Configuration
const sequelize = new Sequelize(
    process.env.DB_NAME || 'socialsphere',
    process.env.DB_USER || 'postgres',
    process.env.DB_PASSWORD || 'postgres',
    {
        host: process.env.DB_HOST || 'localhost',
        port: process.env.DB_PORT || 5432,
        dialect: 'postgres',
        logging: process.env.NODE_ENV === 'development' ? console.log : false,
        pool: {
            max: 10,
            min: 0,
            acquire: 30000,
            idle: 10000
        },
        dialectOptions: {
            ssl: process.env.DB_SSL === 'true' ? {
                require: true,
                rejectUnauthorized: false
            } : false
        }
    }
);

// Redis Configuration for caching and real-time features
const redisClient = redis.createClient({
    host: process.env.REDIS_HOST || 'localhost',
    port: process.env.REDIS_PORT || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: process.env.REDIS_DB || 0
});

redisClient.on('error', (err) => console.error('Redis Client Error:', err));
redisClient.on('connect', () => console.log('✅ Redis connected successfully'));

// Initialize Redis connection
(async () => {
    try {
        await redisClient.connect();
    } catch (error) {
        console.error('Failed to connect to Redis:', error);
    }
})();

// Define Models

// User Model
const User = sequelize.define('User', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    username: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false
    },
    email: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: false,
        validate: {
            isEmail: true
        }
    },
    password: {
        type: DataTypes.STRING,
        allowNull: false
    },
    fullName: {
        type: DataTypes.STRING,
        allowNull: false
    },
    avatar: {
        type: DataTypes.STRING,
        defaultValue: null
    },
    phoneNumber: {
        type: DataTypes.STRING,
        unique: true,
        allowNull: true
    },
    bio: {
        type: DataTypes.TEXT,
        defaultValue: null
    },
    status: {
        type: DataTypes.ENUM('online', 'offline', 'away', 'busy'),
        defaultValue: 'offline'
    },
    lastSeen: {
        type: DataTypes.DATE,
        defaultValue: DataTypes.NOW
    },
    isVerified: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true
    },
    preferences: {
        type: DataTypes.JSONB,
        defaultValue: {
            notifications: true,
            darkMode: true,
            language: 'en'
        }
    }
}, {
    timestamps: true,
    indexes: [
        { fields: ['email'] },
        { fields: ['username'] },
        { fields: ['phoneNumber'] }
    ]
});

// Chat Model
const Chat = sequelize.define('Chat', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    type: {
        type: DataTypes.ENUM('direct', 'group', 'channel'),
        allowNull: false
    },
    name: {
        type: DataTypes.STRING,
        allowNull: true
    },
    avatar: {
        type: DataTypes.STRING,
        defaultValue: null
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false
    },
    settings: {
        type: DataTypes.JSONB,
        defaultValue: {
            isPrivate: false,
            allowInvites: true,
            messageRetention: 0 // 0 = forever, number of days otherwise
        }
    }
}, {
    timestamps: true
});

// Message Model
const Message = sequelize.define('Message', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    chatId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    senderId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    content: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    type: {
        type: DataTypes.ENUM('text', 'image', 'video', 'audio', 'file', 'poll', 'location', 'contact'),
        defaultValue: 'text'
    },
    attachments: {
        type: DataTypes.JSONB,
        defaultValue: []
    },
    replyTo: {
        type: DataTypes.UUID,
        allowNull: true
    },
    isEdited: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    isDeleted: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    expiresAt: {
        type: DataTypes.DATE,
        allowNull: true
    },
    metadata: {
        type: DataTypes.JSONB,
        defaultValue: {}
    }
}, {
    timestamps: true,
    indexes: [
        { fields: ['chatId'] },
        { fields: ['senderId'] },
        { fields: ['createdAt'] }
    ]
});

// Reaction Model
const Reaction = sequelize.define('Reaction', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    messageId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    userId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    emoji: {
        type: DataTypes.STRING,
        allowNull: false
    }
}, {
    timestamps: true,
    indexes: [
        { fields: ['messageId'] },
        { fields: ['userId'] }
    ]
});

// Channel Model (for team collaboration)
const Channel = sequelize.define('Channel', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    avatar: {
        type: DataTypes.STRING,
        defaultValue: null
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    isPrivate: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false
    },
    settings: {
        type: DataTypes.JSONB,
        defaultValue: {
            allowMemberInvites: true,
            readOnly: false
        }
    }
}, {
    timestamps: true
});

// Event Model
const Event = sequelize.define('Event', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    name: {
        type: DataTypes.STRING,
        allowNull: false
    },
    description: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    avatar: {
        type: DataTypes.STRING,
        defaultValue: null
    },
    startDate: {
        type: DataTypes.DATE,
        allowNull: false
    },
    endDate: {
        type: DataTypes.DATE,
        allowNull: true
    },
    location: {
        type: DataTypes.JSONB,
        defaultValue: {}
    },
    createdBy: {
        type: DataTypes.UUID,
        allowNull: false
    },
    status: {
        type: DataTypes.ENUM('planning', 'confirmed', 'ongoing', 'completed', 'cancelled'),
        defaultValue: 'planning'
    },
    budget: {
        type: DataTypes.DECIMAL(10, 2),
        defaultValue: 0
    },
    metadata: {
        type: DataTypes.JSONB,
        defaultValue: {
            theme: null,
            dressCode: null,
            menu: [],
            tasks: []
        }
    }
}, {
    timestamps: true
});

// RSVP Model
const RSVP = sequelize.define('RSVP', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    eventId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    userId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    status: {
        type: DataTypes.ENUM('pending', 'accepted', 'declined', 'maybe'),
        defaultValue: 'pending'
    },
    plusOne: {
        type: DataTypes.INTEGER,
        defaultValue: 0
    },
    notes: {
        type: DataTypes.TEXT,
        allowNull: true
    }
}, {
    timestamps: true
});

// Post Model (for social features)
const Post = sequelize.define('Post', {
    id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
    },
    userId: {
        type: DataTypes.UUID,
        allowNull: false
    },
    content: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    attachments: {
        type: DataTypes.JSONB,
        defaultValue: []
    },
    visibility: {
        type: DataTypes.ENUM('public', 'friends', 'private'),
        defaultValue: 'friends'
    },
    expiresAt: {
        type: DataTypes.DATE,
        allowNull: false // Posts expire after 7 days
    },
    eventId: {
        type: DataTypes.UUID,
        allowNull: true
    }
}, {
    timestamps: true,
    indexes: [
        { fields: ['userId'] },
        { fields: ['eventId'] },
        { fields: ['expiresAt'] }
    ]
});

// Define Associations
User.hasMany(Message, { foreignKey: 'senderId' });
Message.belongsTo(User, { foreignKey: 'senderId' });

Chat.hasMany(Message, { foreignKey: 'chatId' });
Message.belongsTo(Chat, { foreignKey: 'chatId' });

Message.hasMany(Reaction, { foreignKey: 'messageId' });
Reaction.belongsTo(Message, { foreignKey: 'messageId' });

User.hasMany(Reaction, { foreignKey: 'userId' });
Reaction.belongsTo(User, { foreignKey: 'userId' });

Event.hasMany(RSVP, { foreignKey: 'eventId' });
RSVP.belongsTo(Event, { foreignKey: 'eventId' });

User.hasMany(RSVP, { foreignKey: 'userId' });
RSVP.belongsTo(User, { foreignKey: 'userId' });

User.hasMany(Post, { foreignKey: 'userId' });
Post.belongsTo(User, { foreignKey: 'userId' });

Event.hasMany(Post, { foreignKey: 'eventId' });
Post.belongsTo(Event, { foreignKey: 'eventId' });

// Database Functions
const db = {
    sequelize,
    Sequelize,
    redis: redisClient,
    models: {
        User,
        Chat,
        Message,
        Reaction,
        Channel,
        Event,
        RSVP,
        Post
    },

    // Initialize database
    async init() {
        try {
            await sequelize.authenticate();
            console.log('✅ Database connection established successfully');
            
            // Sync all models
            if (process.env.NODE_ENV === 'development') {
                await sequelize.sync({ alter: true });
                console.log('✅ Database models synchronized');
            }
        } catch (error) {
            console.error('❌ Unable to connect to the database:', error);
            throw error;
        }
    },

    // Create message
    async createMessage(data) {
        return await Message.create(data);
    },

    // Add reaction
    async addReaction(messageId, userId, emoji) {
        return await Reaction.create({ messageId, userId, emoji });
    },

    // Get user by ID
    async getUserById(id) {
        return await User.findByPk(id, {
            attributes: { exclude: ['password'] }
        });
    },

    // Cache user session in Redis
    async cacheUserSession(userId, sessionData, ttl = 86400) {
        await redisClient.setEx(`session:${userId}`, ttl, JSON.stringify(sessionData));
    },

    // Get cached user session
    async getCachedUserSession(userId) {
        const data = await redisClient.get(`session:${userId}`);
        return data ? JSON.parse(data) : null;
    },

    // Close connections
    async close() {
        await sequelize.close();
        await redisClient.quit();
        console.log('Database connections closed');
    }
};

module.exports = db;
