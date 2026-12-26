export const config = {
  port: process.env.PORT || 3000,
  pgUri: process.env.PG_URI,
  pgTestUri: process.env.PG_TEST_URI,
  jwtSecret: process.env.JWT_SECRET,
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};
