import swaggerJsdoc from 'swagger-jsdoc';

export function buildSwaggerSpec(config) {
  const options = {
    definition: {
      openapi: '3.0.3',
      info: {
        title: 'Mini-game Backend API',
        version: '1.0.0',
        description: 'API documentation for the mini-game backend service.'
      },
      servers: [
        {
          url: `http://localhost:${config.port}`,
          description: 'Local server'
        }
      ],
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

