export default {
  testEnvironment: "node",
  testMatch: ["<rootDir>/tests/jest/**/*.test.js"],
  extensionsToTreatAsEsm: [".jsx"],
  transform: {
    "^.+\\.jsx$": "<rootDir>/tests/jest/support/jsx-transform.cjs",
  },
  moduleNameMapper: {
    "\\.(css|jpg|jpeg|png|svg)$": "<rootDir>/tests/jest/support/asset-stub.js",
  },
  coverageProvider: "v8",
  collectCoverageFrom: ["server/**/*.js", "web/**/*.js", "web/**/*.jsx"],
  coverageDirectory: "coverage/jest",
  coverageReporters: ["text", "html", "lcovonly", "json-summary", "json"],
};
