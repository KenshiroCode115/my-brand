import 'dotenv/config';

const config = {
  port: parseInt(process.env.PORT, 10) || 3001,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || 'changeme-in-production',
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || '',
  databaseUrl: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/quizrush',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
};

export default config;
