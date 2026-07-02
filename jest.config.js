/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jsdom',
  testMatch: ['**/tests/**/*.test.js'],
  collectCoverageFrom: ['js/app.js'],
  coverageThreshold: {
    global: {
      statements: 80,
    },
  },
};
