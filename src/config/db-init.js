// Equivalent of SET search_path TO attendance, public
const sequelize = require('./database');

async function initDatabase() {
  try {
    await sequelize.authenticate();
    console.log('Database connection established');
    
    // Set search path (equivalent to PostgreSQL SET search_path)
    await sequelize.query('SET search_path TO attendance, public');
    console.log('Search path set to attendance schema');
    
    return true;
  } catch (error) {
    console.error('Database initialization error:', error);
    throw error;
  }
}

module.exports = initDatabase;