import swaggerJsdoc from 'swagger-jsdoc';

export function buildSwaggerSpec(config) {
  const servers = [
    {
      url: `http://localhost:${config.port}`,
      description: 'Local Development'
    }
  ];

  // Add production server if PRODUCTION_URL is set
  if (process.env.PRODUCTION_URL) {
    servers.unshift({
      url: process.env.PRODUCTION_URL,
      description: 'Production Server'
    });
  }

  const options = {
    definition: {
      openapi: '3.0.3',
      info: {
        title: 'Flutter Mini-game Backend API',
        version: '1.0.0',
        description: `
# Mini-game Backend API

RESTful API và WebSocket server cho Flutter mini-game app.

## Features
- 🎮 Multi-game support (Caro, Sudoku, Puzzle, Rubik)
- 👥 Social features (Friends, Chat, Invites)
- 🏆 Leaderboard & Statistics
- 🔒 JWT Authentication
- ⚡ Real-time WebSocket (Socket.IO)
- 📊 Rate limiting & Caching

## Authentication
Sử dụng Bearer token trong header:
\`\`\`
Authorization: Bearer <access_token>
\`\`\`

## WebSocket Namespace
Connect to \`/ws\` namespace với auth token.
        `.trim(),
        contact: {
          name: 'API Support',
          email: 'support@minigame.com'
        },
        license: {
          name: 'MIT',
          url: 'https://opensource.org/licenses/MIT'
        }
      },
      servers,
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT'
          }
        }
      },
      security: [{ bearerAuth: [] }],
      tags: [
        { name: 'Auth' },
        { name: 'Users' },
        { name: 'Sudoku' },
        { name: 'Caro' },
        { name: 'Puzzle' },
        { name: 'Rubik' },
        { name: 'Scores' },
        { name: 'Leaderboard' },
        { name: 'Friends' },
        { name: 'Chat' },
        { name: 'Invites' },
        { name: 'Matches' },
        { name: 'Health' }
      ]
    },
    apis: ['src/**/*.routes.js', 'src/**/*.controller.js']
  };

  return swaggerJsdoc(options);
}

