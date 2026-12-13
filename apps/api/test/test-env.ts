/** The database the test suite owns. Override with TEST_DATABASE_URL. */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgresql://nexastore:nexastore@localhost:5432/nexastore_test?schema=public';
