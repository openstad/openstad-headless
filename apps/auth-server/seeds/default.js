const randomToken = require('../utils/randomToken');

const removeProtocol = (url) => {
  return url
    ? url.replace('http://', '').replace('https://', '').replace(/\/$/, '')
    : '';
};

module.exports = async function seed(db) {
  let clientId = process.env.AUTH_FIRST_CLIENT_ID
    ? process.env.AUTH_FIRST_CLIENT_ID
    : randomToken();
  let clientSecret = process.env.AUTH_FIRST_CLIENT_SECRET
    ? process.env.AUTH_FIRST_CLIENT_SECRET
    : randomToken();
  let adminClientId = process.env.AUTH_ADMIN_CLIENT_ID
    ? process.env.AUTH_ADMIN_CLIENT_ID
    : randomToken();
  let adminClientSecret = process.env.AUTH_ADMIN_CLIENT_SECRET
    ? process.env.AUTH_ADMIN_CLIENT_SECRET
    : randomToken();
  let headlessClientId = process.env.AUTH_HEADLESS_CLIENT_ID
    ? process.env.AUTH_HEADLESS_CLIENT_ID
    : randomToken();
  let headlessClientSecret = process.env.AUTH_HEADLESS_CLIENT_SECRET
    ? process.env.AUTH_HEADLESS_CLIENT_SECRET
    : randomToken();

  let adminUrl = process.env.ADMIN_URL
    ? process.env.ADMIN_URL
    : process.env.APP_URL;
  let headlessUrl = process.env.HEADLESS_URL
    ? process.env.HEADLESS_URL
    : 'http://localhost:3000';

  let allowedDomains =
    process.env.NODE_ENV === 'development' ? ['localhost'] : [];
  let apiDomain =
    process.env.API_DOMAIN || removeProtocol(process.env.API_URL) || '';
  allowedDomains.push(apiDomain);
  let apiDomainWithoutPortnumber = apiDomain.replace(/:\d+/, '');
  if (apiDomain != apiDomainWithoutPortnumber)
    allowedDomains.push(apiDomainWithoutPortnumber);
  let adminDomain =
    process.env.ADMIN_DOMAIN || removeProtocol(process.env.ADMIN_URL) || '';
  allowedDomains.push(adminDomain);
  let adminDomainWithoutPortnumber = adminDomain.replace(/:\d+/, '');
  if (adminDomain != adminDomainWithoutPortnumber)
    allowedDomains.push(adminDomainWithoutPortnumber);

  process.env.AUTH_FIRST_LOGIN_CODE =
    process.env.AUTH_FIRST_LOGIN_CODE || randomToken();
  let uniqueCode = process.env.AUTH_FIRST_LOGIN_CODE;

  console.log('  creating initial clients');
  console.log('    - admin site');
  console.log('      clientId:', adminClientId);

  try {
    await db.Client.create({
      id: 1,
      redirectUrl: '', // deprecated
      name: 'Admin panel',
      description: 'Client for managing the admin panel',
      clientId: adminClientId,
      clientSecret: adminClientSecret,
      authTypes: JSON.stringify(['UniqueCode']),
      requiredUserFields: JSON.stringify(['name']),
      allowedDomains: JSON.stringify(allowedDomains),
      config: JSON.stringify({}),
    });

    console.log('    - default site');
    console.log('      clientId:', clientId);
    await db.Client.create({
      id: 2,
      redirectUrl: '', // deprecated
      name: 'Default site',
      description: 'Client for managing default site',
      clientId: clientId,
      clientSecret: clientSecret,
      authTypes: JSON.stringify(['UniqueCode']),
      requiredUserFields: JSON.stringify(['name']),
      allowedDomains: JSON.stringify(allowedDomains),
      config: JSON.stringify({}),
    });
  } catch (err) {
    console.log(err);
  }

  console.log('  creating initial user');
  try {
    await db.User.create({
      id: 1,
    });
  } catch (err) {
    console.log(err);
  }

  console.log('  creating roles');
  try {
    await db.Role.create({
      id: 1,
      name: 'admin',
    });

    await db.Role.create({
      id: 2,
      name: 'member',
    });

    await db.Role.create({
      id: 3,
      name: 'anonymous',
    });

    await db.Role.create({
      id: 4,
      name: 'moderator',
    });

    await db.Role.create({
      id: 5,
      name: 'editor',
    });
  } catch (err) {
    console.log(err);
  }

  console.log('  creating admin role for user id=1');
  try {
    await db.UserRole.create({
      roleId: 1,
      clientId: 1,
      userId: 1,
    });

    await db.UserRole.create({
      roleId: 1,
      clientId: 2,
      userId: 1,
    });

    await db.UserRole.create({
      roleId: 1,
      clientId: 3,
      userId: 1,
    });
  } catch (err) {
    console.log(err);
  }

  console.log('  creating unique code for user id=1');
  console.log('    use this for your first login:', uniqueCode);
  try {
    await db.UniqueCode.create({
      code: uniqueCode,
      userId: 1,
      clientId: 1,
    });
  } catch (err) {
    console.log(err);
  }

  try {
    await db.UniqueCode.create({
      code: uniqueCode,
      userId: 1,
      clientId: 2,
    });
  } catch (err) {
    console.log(err);
  }

  if (process.env.AUTH_INITIAL_USERS) {
    // Initial users from env var, list of e-mails
    const initialUsers = JSON.parse(process.env.AUTH_INITIAL_USERS);
    console.log('  creating initial users from AUTH_INITIAL_USERS env var');
    for (const initialUser of initialUsers) {
      const user = await db.User.create({
        email: initialUser,
      });

      // Make user admin on client 1
      await db.UserRole.create({
        roleId: 1,
        clientId: 1,
        userId: user.id,
      });

      console.log(
        `    - created user ${initialUser} with admin role on client 1`
      );
    }

    // Set auth type to URL and require 2FA for privileged roles by default
    const adminClient = await db.Client.findOne({ where: { id: 1 } });
    if (!adminClient) {
      throw new Error('Admin client not found');
    }

    await adminClient.update({
      authTypes: JSON.stringify(['Url']),
      twoFactorRoles: JSON.stringify(['admin', 'moderator', 'editor']),
    });

    console.log(
      '  updated admin client to use URL auth type with privileged twoFactorRoles'
    );
  }
};
