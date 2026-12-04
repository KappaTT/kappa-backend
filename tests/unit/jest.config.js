const path = require('path');

const root = path.join(__dirname, '..', '..');

// Unit tests run without serverless offline or a database, unlike the route tests in tests/routes
module.exports = {
  rootDir: root,
  testMatch: ['<rootDir>/tests/unit/**/*.test.js'],
  testEnvironment: 'node',
  transform: {
    '^.+\\.js$': 'babel-jest'
  },
  moduleNameMapper: {
    '^middleware$': '<rootDir>/src/utils/middleware',
    '^utils/(.*)$': '<rootDir>/src/utils/$1',
    '^services/(.*)$': '<rootDir>/src/services/$1',
    '^routes/(.*)$': '<rootDir>/src/routes/$1'
  }
};
