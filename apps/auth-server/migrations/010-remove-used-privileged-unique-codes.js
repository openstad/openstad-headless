module.exports = {
  // Unique codes of privileged users are one-time credentials: remove the
  // ones that were already submitted, according to the login action log.
  async up({ context: queryInterface }) {
    await queryInterface.sequelize.query(`
      DELETE uc FROM unique_codes uc
      INNER JOIN user_roles ur
        ON ur.userId = uc.userId AND ur.clientId = uc.clientId
      INNER JOIN roles r ON r.id = ur.roleId
      WHERE r.name IN ('admin', 'moderator', 'editor')
        AND EXISTS (
          SELECT 1 FROM action_log al
          WHERE al.name = 'UniqueCode'
            AND al.value = uc.code
            AND al.clientId = uc.clientId
        )
    `);
  },

  async down() {
    // Removed codes cannot be restored
  },
};
