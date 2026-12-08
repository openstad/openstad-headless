const SERVER_MANAGED_FIELDS = ['id', 'createdAt', 'updatedAt', 'deletedAt'];

// Returns a copy of a create payload without the keys the database and
// Sequelize own, so clients cannot choose a primary key or backdate/soft-delete a row.
function stripServerManagedFields(data) {
  const result = { ...data };
  SERVER_MANAGED_FIELDS.forEach((field) => delete result[field]);
  return result;
}

module.exports = { stripServerManagedFields };
