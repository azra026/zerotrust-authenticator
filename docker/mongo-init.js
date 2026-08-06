const username = process.env.MONGO_APP_USERNAME;
const password = process.env.MONGO_APP_PASSWORD;
const databaseName = process.env.MONGO_APP_DB;

if (!username || !password || !databaseName) {
  throw new Error('MONGO_APP_USERNAME, MONGO_APP_PASSWORD, and MONGO_APP_DB are required');
}

const applicationDatabase = db.getSiblingDB(databaseName);
if (!applicationDatabase.getUser(username)) {
  applicationDatabase.createUser({
    user: username,
    pwd: password,
    roles: [{ role: 'readWrite', db: databaseName }]
  });
}
