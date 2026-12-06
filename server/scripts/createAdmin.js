/**
 * Creates the in-app admin account, or resets its password.
 *
 *   node scripts/createAdmin.js <email> <password> ["Full Name"]
 *
 * The password is never stored in the repo; keep it somewhere safe.
 */
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

async function main() {
  const [email, password, fullName = 'BijakBeli Admin'] = process.argv.slice(2);
  if (!email || !password) {
    console.log('Usage: node scripts/createAdmin.js <email> <password> ["Full Name"]');
    process.exit(1);
  }
  if (password.length < 8) {
    console.log('Use a password of at least 8 characters.');
    process.exit(1);
  }
  await mongoose.connect(process.env.MONGO_URI);
  let user = await User.findOne({ email: email.toLowerCase() }).select('+password');
  if (user) {
    user.role = 'admin';
    user.password = password; // hashed by the model's pre-save hook
    await user.save();
    console.log(`✅ ${email} is now an admin (password reset).`);
  } else {
    user = await User.create({ fullName, email: email.toLowerCase(), password, role: 'admin' });
    console.log(`✅ Admin account created: ${email}`);
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
